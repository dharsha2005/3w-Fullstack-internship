import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import sharp from "sharp";
import { setTimeout as pause } from "node:timers/promises";

// Only create and drop a randomly named database on local MongoDB.
test("Orbit API integration", async (t) => {
  const MONGODB_URI = "mongodb://127.0.0.1:27017";
  const DB_NAME = "orbit_test_" + randomUUID();
  const client = new MongoClient(MONGODB_URI);
  const db = client.db(DB_NAME);
  const server = spawn(process.execPath, ["index.js"], {
    env: {
      ...process.env,
      PORT: "5189",
      DB_NAME,
      MONGODB_URI,
      JWT_SECRET: randomUUID(),
    },
    stdio: "inherit",
  });
  t.after(async () => {
    server.kill();
    await db.dropDatabase();
    await client.close();
  });
  const url = "http://127.0.0.1:5189";
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(url + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await pause(200);
  }
  let token = "";
  async function request(
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) {
    const response = await fetch(url + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, path + " " + (data.error || ""));
    return data;
  }
  await request("/posts", { text: "unauthorized" }, 401);
  const cred = {
    email: "a@example.org",
    username: "Tester",
    password: randomUUID(),
  };
  await request("/auth/signup", cred, 201);
  await request("/auth/signup", cred, 409);
  await request("/auth/login", { ...cred, password: "incorrect" }, 401);
  token = (await request("/auth/login", cred)).token;
  await request("/posts", { text: "  " }, 400);
  await request("/posts", { image: "data:image/png;base64,abcd" }, 400);
  const image =
    "data:image/png;base64," +
    (
      await sharp({
        create: { width: 5, height: 5, channels: 3, background: "blue" },
      })
        .png()
        .toBuffer()
    ).toString("base64");
  const a = await request("/posts", { image }, 201);
  assert.equal(
    (await fetch(url + "/posts/" + a._id + "/image")).headers.get(
      "content-type",
    ),
    "image/webp",
  );
  const post = await request("/posts", { image, text: "caption" }, 201);
  for (let i = 0; i < 9; i++) await request("/posts", { text: String(i) }, 201);
  const path = "/posts/" + post._id;
  await Promise.all(
    [1, 2, 3].map(() => request(path + "/like", { liked: true }, 200, "PUT")),
  );
  await request(path + "/comments", { text: " " }, 400);
  const result = await request(path + "/comments", { text: "Hello" }, 201);
  assert.deepEqual(result.likes, ["Tester"]);
  assert.equal(result.comments[0].author, "Tester");
  await request("/posts?limit=65", undefined, 400);
  const expanded = await request("/posts?sort=likes&limit=16");
  assert.equal(expanded.items.length, 11);
  assert.equal(expanded.next, null);
  for (const sort of ["latest", "likes", "comments"]) {
    const first = await request("/posts?sort=" + sort);
    if (sort !== "latest") assert.equal(first.items[0]._id, post._id);
    const last = await request("/posts?sort=" + sort + "&before=" + first.next);
    assert.equal(last.next, null);
    assert.equal(
      new Set([...first.items, ...last.items].map((p) => p._id)).size,
      11,
    );
  }
  assert.equal(
    (await request(path + "/like", { liked: false }, 200, "PUT")).likeCount,
    0,
  );
  assert.deepEqual(
    (await db.listCollections().toArray()).map((x) => x.name).sort(),
    ["posts", "users"],
  );
});
