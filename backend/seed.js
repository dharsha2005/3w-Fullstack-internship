import { connect, posts, users, client } from "./db.js";
import sharp from "sharp";
await connect();
try {
  if ((await posts.countDocuments()) || (await users.countDocuments()))
    throw Error("Seed only an empty database.");
  const people = [
    "Meera",
    "Arjun",
    "Nila",
    "Asha",
    "Kavin",
    "Riya",
    "Deepak",
    "Sana",
  ];
  // Reserved, non-login sample accounts with no usable credentials.
  await users.insertMany(
    people.map((username) => ({
      username,
      handle: username.toLowerCase(),
      email: username + "@example.invalid",
      demo: true,
    })),
  );
  const samples = [
    [
      "Arjun",
      "First light over the tea gardens in Munnar. Worth the 5 am alarm. 🌿\n#Munnar #Travel",
      7,
      [
        ["Meera", "That light through the hills! 😍"],
        ["Nila", "Adding this to my weekend list."],
      ],
    ],
    [
      "Meera",
      "Just shipped my first React app! What’s the first thing you built with JavaScript? 💻",
      3,
      [["Sana", "A little timer for study sessions."]],
    ],
    [
      "Kavin",
      "Sunday cricket at 7 tomorrow. Anyone joining us at the ground?",
      1,
      [],
    ],
    [
      "Nila",
      "What’s one book you keep going back to? Looking for my next read. 📚",
      2,
      [["Riya", "The Little Prince."]],
    ],
  ];
  for (const [i, [author, text, n, replies]] of Array.from(
    samples.entries(),
  ).reverse()) {
    const createdAt = new Date(Date.now() - (12 + 45 * i) * 60000);
    const image =
      i === 0 ? await sharp("munnar.png").resize(1280).webp().toBuffer() : null;
    await posts.insertOne({
      author,
      text,
      createdAt,
      image,
      hasImage: !!image,
      likes: people.filter((x) => x !== author).slice(0, n),
      likeCount: n,
      comments: replies.map(([author, text]) => ({ author, text, createdAt })),
      commentCount: replies.length,
    });
  }
} finally {
  await client.close();
}
