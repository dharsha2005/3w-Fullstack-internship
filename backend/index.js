import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import cors from "cors";
import jwt from "jsonwebtoken";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ObjectId } from "mongodb";
import sharp from "sharp";
import { connect, users, posts } from "./db.js";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set a long random JWT_SECRET in backend/.env");
const hash = promisify(scrypt);
const app = express();
if (process.env.RENDER) app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(
  "/auth",
  rateLimit({
    windowMs: 600000,
    limit: 40,
    message: { error: "Too many attempts. Wait ten minutes." },
  }),
);
app.use(express.json({ limit: "6mb" }));
app.get("/health", (_, res) => res.json({ ok: true }));

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(Error(message), { status });
}
const clean = (value) => (typeof value === "string" ? value.trim() : "");
function id(value) {
  check(
    typeof value === "string" && /^[a-f0-9]{24}$/i.test(value),
    "Invalid ID",
  );
  return new ObjectId(value);
}
app.post("/auth/:mode", async (req, res) => {
  const { username, email, password } = req.body || {};
  const address = clean(email).toLowerCase();
  check(
    address.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address),
    "Enter a valid email.",
  );
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      password.length <= 128,
    "Use 8–128 characters for your password.",
  );
  if (req.params.mode === "signup") {
    const name = clean(username);
    check(
      /^[a-zA-Z0-9_]{3,24}$/.test(name),
      "Use 3–24 letters, digits or underscores for your username.",
    );
    const salt = randomBytes(16).toString("hex");
    const digest = (await hash(password, salt, 64)).toString("hex");
    await users.insertOne({
      username: name,
      handle: name.toLowerCase(),
      email: address,
      salt,
      digest,
    });
    return res.status(201).json({ ok: true });
  }
  check(req.params.mode === "login", "Unknown route", 404);
  const user = await users.findOne({ email: address });
  const digest = await hash(password, user?.salt || "invalid", 64);
  check(
    user?.digest && timingSafeEqual(digest, Buffer.from(user.digest, "hex")),
    "Incorrect email or password.",
    401,
  );
  res.json({
    username: user.username,
    token: jwt.sign({ username: user.username }, secret, { expiresIn: "7d" }),
  });
});
function auth(req, res, next) {
  try {
    req.name = jwt.verify(
      req.get("Authorization")?.split(" ")[1],
      secret,
    ).username;
  } catch {
    return res.status(401).json({ error: "Please sign in again." });
  }
  next();
}

// A single Render instance broadcasts changes. Clients reconnect automatically.
const streams = new Set();
app.get("/events", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
  });
  res.write(": connected\n\n");
  streams.add(res);
  const timer = setInterval(() => res.write(": ping\n\n"), 20000);
  res.on("close", () => {
    clearInterval(timer);
    streams.delete(res);
  });
});
function publish(post, res) {
  check(post, "Post not found.", 404);
  for (const stream of streams)
    stream.write("data: " + JSON.stringify(post) + "\n\n");
  res.json(post);
}
// Exclude binary data from every feed response. Images load lazily by ID.
const projection = { image: 0 };
app.get("/posts", async (req, res) => {
  const { before, author, liked, sort } = req.query;
  const limit = Number(req.query.limit ?? 8);
  check(Number.isInteger(limit) && limit >= 1 && limit <= 64, "Invalid page size");
  const rank =
    sort === "likes"
      ? "likeCount"
      : sort === "comments"
        ? "commentCount"
        : null;
  const filter = {};
  if (before) {
    const [key, n] = String(before).split(":");
    const older = { _id: { $lt: id(key) } };
    if (rank) {
      check(Number.isSafeInteger(+n), "Invalid cursor");
      filter.$and = [
        { $or: [{ [rank]: { $lt: +n } }, { [rank]: +n, ...older }] },
      ];
    } else Object.assign(filter, older);
  }
  if (author) filter.author = clean(author);
  if (liked) filter.likes = clean(liked);
  const rows = await posts
    .find(filter, { projection })
    .sort(rank ? { [rank]: -1, _id: -1 } : { _id: -1 })
    .limit(limit + 1)
    .toArray();
  res.json({
    items: rows.slice(0, limit),
    next:
      rows.length > limit
        ? String(rows[limit - 1]._id) + (rank ? ":" + rows[limit - 1][rank] : "")
        : null,
  });
});
app.get("/posts/:id/image", async (req, res) => {
  const row = await posts.findOne(
    { _id: id(req.params.id) },
    { projection: { image: 1 } },
  );
  check(row?.image, "Image missing.", 404);
  res
    .set("Cache-Control", "public,max-age=86400")
    .type("webp")
    .send(Buffer.from(row.image.buffer));
});
app.post("/posts", auth, async (req, res) => {
  const text = clean(req.body?.text),
    data = clean(req.body?.image);
  check(text || data, "Add a message or a photo.");
  check(text.length <= 2000, "Maximum 2,000 characters.");
  const post = {
    author: req.name,
    text,
    hasImage: !!data,
    likes: [],
    comments: [],
    likeCount: 0,
    commentCount: 0,
    createdAt: new Date(),
  };
  let image;
  if (data) {
    check(
      /^data:image\/(jpeg|png|webp);base64,/.test(data),
      "Choose a JPEG, PNG or WebP.",
    );
    const bytes = Buffer.from(data.split(",")[1], "base64");
    check(bytes.length <= 4194304, "Maximum image size is 4 MB.");
    try {
      const source = sharp(bytes, { limitInputPixels: 32000000 });
      check(
        ["jpeg", "png", "webp"].includes((await source.metadata()).format),
        "Invalid photo.",
      );
      image = await source
        .rotate()
        .resize(1440, 1440, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer();
    } catch {
      check(false, "Choose a valid photo up to 32 megapixels.");
    }
  }
  const { insertedId } = await posts.insertOne({ ...post, image });
  publish({ ...post, _id: insertedId }, res.status(201));
});
app.put("/posts/:id/like", auth, async (req, res) => {
  check(typeof req.body?.liked === "boolean", "Specify liked.");
  const op = req.body.liked ? "$setUnion" : "$setDifference";
  publish(
    await posts.findOneAndUpdate(
      { _id: id(req.params.id) },
      [
        { $set: { likes: { [op]: ["$likes", [req.name]] } } },
        { $set: { likeCount: { $size: "$likes" } } },
      ],
      { returnDocument: "after", projection },
    ),
    res,
  );
});
app.post("/posts/:id/comments", auth, async (req, res) => {
  const text = clean(req.body?.text);
  check(text && text.length <= 500, "Use 1–500 characters.");
  const comment = { author: req.name, text, createdAt: new Date() };
  // Reserve headroom for another comment under MongoDB's BSON limit.
  const _id = id(req.params.id);
  const post = await posts.findOneAndUpdate(
    { _id, $expr: { $lt: [{ $bsonSize: "$$ROOT" }, 15 * 1024 * 1024] } },
    { $push: { comments: comment }, $inc: { commentCount: 1 } },
    { returnDocument: "after", projection },
  );
  if (!post) {
    const present = await posts.findOne({ _id }, { projection: { _id: 1 } });
    check(present, "Post not found.", 404);
    check(false, "This post has reached its comment capacity.", 409);
  }
  publish(post, res.status(201));
});
app.use((err, req, res, next) => {
  if (err.code === 11000)
    return res.status(409).json({ error: "Email or username already taken." });
  const status = err.status || 500;
  if (status === 500) console.error(err.name, err.code);
  res
    .status(status)
    .json({
      error:
        status === 500
          ? "Server error. Try again."
          : status === 413
            ? "File too large."
            : err.type
              ? "Invalid request."
              : err.message,
    });
});
await connect();
app.listen(process.env.PORT || 5000, () => console.log("Orbit API ready"));
