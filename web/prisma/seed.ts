// Recreates the mock data from the original static pages so the app looks the same on first run.
// Demo login: abena@folio.test / folio-demo
import { PrismaClient, type RoomRole } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const db = new PrismaClient();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
const daysAgo = (d: number) => hoursAgo(d * 24);

async function main() {
  await db.$transaction([
    db.challengeSubmission.deleteMany(),
    db.challenge.deleteMany(),
    db.season.deleteMany(),
    db.notification.deleteMany(),
    db.flag.deleteMany(),
    db.reaction.deleteMany(),
    db.comment.deleteMany(),
    db.thread.deleteMany(),
    db.annotation.deleteMany(),
    db.review.deleteMany(),
    db.readingSession.deleteMany(),
    db.collectionBook.deleteMany(),
    db.collection.deleteMany(),
    db.userBook.deleteMany(),
    db.roomInvite.deleteMany(),
    db.roomBook.deleteMany(),
    db.roomMember.deleteMany(),
    db.room.deleteMany(),
    db.book.deleteMany(),
    db.follow.deleteMany(),
    db.user.deleteMany(),
  ]);

  const passwordHash = await hash("folio-demo");
  const mk = (name: string, handle: string, location: string, interests: string[], bio?: string) =>
    db.user.create({
      data: { name, handle, email: `${handle.split(".")[0]}@folio.test`, passwordHash, location, interests, bio },
    });

  const abena = await mk("Abena Mensah", "abena.reads", "Accra, Ghana", ["African Literature", "Technology", "Business", "Faith"],
    "Product designer & lifelong reader. Mostly found in African literary fiction, technology strategy, and quiet Sunday study circles.");
  const kwame = await mk("Kwame Boateng", "kwame", "Accra", ["African Literature", "Fiction"]);
  const akosua = await mk("Akosua Mensah", "akosua", "Kumasi", ["Technology", "Business"]);
  const efua = await mk("Efua Asante", "efua", "Takoradi", ["Faith", "Personal Development"]);
  const kofi = await mk("Kofi Boateng", "kofi", "Tema", ["African Literature"]);
  const ama = await mk("Ama Serwaa", "ama", "Accra", ["Fiction"]);

  await db.follow.createMany({ data: [{ followerId: abena.id, followeeId: kwame.id }, { followerId: kwame.id, followeeId: abena.id }] });

  const book = (title: string, author: string, format: "EPUB" | "PDF", pageCount: number, category: string, description?: string) =>
    db.book.create({ data: { title, author, format, pageCount, category, description, visibility: "PUBLIC_CATALOG" } });

  const americanah = await book("Americanah", "Chimamanda Ngozi Adichie", "EPUB", 402, "African Literature",
    "A sharp, observant story of love, identity, and belonging across continents as Ifemelu and Obinze navigate life away from home and the pull of returning.");
  const lean = await book("The Lean Startup", "Eric Ries", "PDF", 270, "Business");
  const atomic = await book("Atomic Habits", "James Clear", "EPUB", 320, "Personal Development");
  const stay = await book("Stay with Me", "Ayọ̀bámi Adébáyọ̀", "EPUB", 296, "African Literature");
  const purple = await book("Purple Hibiscus", "Chimamanda Ngozi Adichie", "EPUB", 307, "African Literature");
  const things = await book("Things Fall Apart", "Chinua Achebe", "EPUB", 209, "African Literature");
  const hurry = await book("The Ruthless Elimination of Hurry", "John Mark Comer", "EPUB", 304, "Faith");
  const zero = await book("Zero to One", "Peter Thiel", "EPUB", 224, "Business");

  // Abena's shelf
  await db.userBook.createMany({
    data: [
      { userId: abena.id, bookId: americanah.id, status: "READING", progressPct: 54, currentPage: 218, location: "page:218", lastReadAt: hoursAgo(1) },
      { userId: abena.id, bookId: lean.id, status: "READING", progressPct: 28, currentPage: 76, location: "page:76", lastReadAt: hoursAgo(20) },
      { userId: abena.id, bookId: atomic.id, status: "COMPLETED", progressPct: 100, currentPage: 320, lastReadAt: daysAgo(20) },
      { userId: abena.id, bookId: stay.id, status: "COMPLETED", progressPct: 100, currentPage: 296, lastReadAt: daysAgo(40) },
      { userId: abena.id, bookId: purple.id },
      { userId: abena.id, bookId: things.id },
      { userId: kwame.id, bookId: americanah.id, status: "READING", progressPct: 60, currentPage: 240, lastReadAt: hoursAgo(2) },
    ],
  });

  const afLit = await db.collection.create({ data: { userId: abena.id, name: "African Literature" } });
  await db.collectionBook.createMany({
    data: [americanah, stay, purple, things].map((b) => ({ collectionId: afLit.id, bookId: b.id })),
  });
  await db.collection.create({ data: { userId: abena.id, name: "Product & Strategy", books: { create: [{ bookId: lean.id }, { bookId: atomic.id }] } } });
  await db.collection.create({ data: { userId: abena.id, name: "Classics & Reflection" } });

  // 12-day streak of reading sessions; 34 pages today
  await db.readingSession.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({
      userId: abena.id, bookId: americanah.id, startedAt: hoursAgo(i * 24 + 1), minutes: 25, pagesRead: i === 0 ? 34 : 20,
    })),
  });

  // Rooms
  const room = async (
    slug: string, name: string, description: string, visibility: "PUBLIC" | "PRIVATE", owner: { id: string },
    members: [{ id: string }, RoomRole, ("ACTIVE" | "PENDING")?][], requiresApproval = false,
  ) =>
    db.room.create({
      data: {
        slug, name, description, visibility, requiresApproval, ownerId: owner.id,
        members: { create: [{ userId: owner.id, role: "OWNER" }, ...members.map(([u, role, status]) => ({ userId: u.id, role, status: status ?? "ACTIVE" }))] },
      },
    });

  const panAf = await room("pan-african-fiction-club", "Pan-African Fiction Club",
    "A calm weekly circle reading contemporary and classic African literature together. Spoilers for upcoming chapters stay marked by chapter number.",
    "PUBLIC", kwame, [[abena, "ADMIN"], [akosua, "MODERATOR"], [efua, "MEMBER"], [kofi, "MEMBER", "PENDING"], [ama, "MEMBER", "PENDING"]], true);
  const tech = await room("accra-tech-product-circle", "Accra Tech & Product Circle",
    "Product strategy, startups and technology books, read one chapter at a time.", "PUBLIC", akosua, [[abena, "MEMBER"], [kwame, "MEMBER"]]);
  const sunday = await room("sunday-faith-leadership", "Sunday Faith & Leadership",
    "Weekly study on faith and leadership.", "PRIVATE", efua, [[abena, "MEMBER"]], true);
  await room("kumasi-literary-society", "Kumasi Literary Society",
    "Exploring Ghanaian fiction, poetry, and historical essays every Sunday evening.", "PUBLIC", kofi, []);
  const founders = await room("west-african-founders-book-club", "West African Founders Book Club",
    "Bi-weekly deep dives on technology, product strategy, and scaling teams.", "PUBLIC", akosua, []);
  await room("quiet-faith-theology-circle", "Quiet Faith & Theology Circle",
    "Invite-preferred study group sharing weekly chapter reflections and prayers.", "PRIVATE", efua, [], true);

  await db.roomBook.createMany({
    data: [
      { roomId: panAf.id, bookId: americanah.id, addedById: kwame.id, shelf: "CURRENT" },
      { roomId: panAf.id, bookId: purple.id, addedById: abena.id, shelf: "NEXT" },
      { roomId: panAf.id, bookId: stay.id, addedById: kwame.id, shelf: "COMPLETED" },
      { roomId: tech.id, bookId: lean.id, addedById: akosua.id, shelf: "CURRENT" },
      { roomId: sunday.id, bookId: hurry.id, addedById: efua.id, shelf: "CURRENT" },
      { roomId: founders.id, bookId: zero.id, addedById: akosua.id, shelf: "CURRENT" },
    ],
  });

  // Annotations: shared highlights + Abena's private notes
  const blogHighlight = await db.annotation.create({
    data: { userId: kwame.id, bookId: americanah.id, roomId: panAf.id, visibility: "ROOM", locator: "page:214", page: 214, chapter: "14",
      quote: "Ifemelu’s blog becomes her way of translating silence into something named and visible.", createdAt: hoursAgo(0.4) },
  });
  await db.annotation.create({
    data: { userId: akosua.id, bookId: americanah.id, roomId: panAf.id, visibility: "ROOM", locator: "page:189", page: 189, chapter: "13",
      quote: "Every city asks its newcomers to edit their sentences before they speak, yet the truest stories always surface in the margins we keep for ourselves." },
  });
  await db.annotation.createMany({
    data: [
      { userId: abena.id, bookId: americanah.id, visibility: "PRIVATE", locator: "page:218", page: 218, chapter: "14",
        quote: "Every city asks its newcomers to edit their sentences before they speak", note: "Reminds me of moving between Accra and London—how quickly your ear adjusts." },
      { userId: abena.id, bookId: americanah.id, visibility: "PRIVATE", locator: "page:201", page: 201, chapter: "13", quote: "the pull of returning", note: "Compare with Purple Hibiscus." },
    ],
  });
  await db.comment.create({
    data: { annotationId: blogHighlight.id, authorId: abena.id, createdAt: hoursAgo(0.17),
      body: "Yes! She stops translating everyday references for an outside audience and writes directly from inside the room." },
  });

  const voiceThread = await db.thread.create({
    data: { roomId: panAf.id, bookId: americanah.id, chapter: "14", authorId: kwame.id, lastReplyAt: hoursAgo(0.4),
      title: "How does Ifemelu’s voice shift once she returns to Accra?",
      body: "Notice how her tone changes the moment she lands back in Accra—less explanatory, more observational. Did anyone else feel that shift in Chapter 14?" },
  });
  await db.thread.create({
    data: { roomId: tech.id, bookId: lean.id, chapter: "4", authorId: akosua.id, lastReplyAt: hoursAgo(2),
      title: "How are teams in West Africa running validated learning sprints when distribution channels are still relationship-led?" },
  });

  // One reported reply so the moderation queue has something in it.
  const spoiler = await db.comment.create({
    data: { threadId: voiceThread.id, authorId: efua.id, createdAt: hoursAgo(0.3),
      body: "Wait until Ch. 22 — once she and Obinze finally reunite, the whole return makes sense." },
  });
  await db.flag.create({
    data: { roomId: panAf.id, targetType: "COMMENT", targetId: spoiler.id, reporterId: akosua.id, createdAt: hoursAgo(0.2),
      reason: "Contains unspoilered ending details from Ch. 22 while most of the room is on Ch. 14." },
  });

  await db.review.create({ data: { userId: efua.id, bookId: americanah.id, rating: 5, body: "Witty, unsparing, and deeply rewarding to read alongside a discussion room." } });

  await db.notification.createMany({
    data: [
      { userId: abena.id, type: "REPLY", payload: { actorName: "Kwame Boateng", text: "replied to your highlight in Americanah Ch. 14." }, createdAt: hoursAgo(1) },
      { userId: abena.id, type: "SHARED_HIGHLIGHT", payload: { roomSlug: panAf.slug, text: "6 new highlights shared in Pan-African Fiction Club." }, createdAt: hoursAgo(3) },
      { userId: abena.id, type: "JOIN_REQUEST", payload: { roomSlug: panAf.slug, text: "2 readers asked to join Pan-African Fiction Club." }, createdAt: hoursAgo(0.25) },
    ],
  });

  // Competition
  const season = await db.season.create({ data: { roomId: panAf.id, number: 4, startsAt: daysAgo(14), endsAt: daysAgo(-4) } });
  await db.challenge.createMany({
    data: [
      { roomId: panAf.id, seasonId: season.id, type: "PAGE_TARGET", bookId: americanah.id, prompt: "Read Ch. 14–16 of Americanah (65 pages)",
        answer: { pages: 65 }, points: 100, dueAt: daysAgo(-4), createdById: kwame.id },
      { roomId: panAf.id, seasonId: season.id, type: "PASSAGE_HUNT", bookId: americanah.id,
        prompt: "Locate the exact line in Americanah Ch. 14 where Ifemelu reflects on how cities ask newcomers to edit their sentences before they speak.",
        answer: { quote: "Every city asks its newcomers to edit their sentences before they speak", page: 189 }, points: 50, dueAt: daysAgo(-4), createdById: kwame.id },
      { roomId: panAf.id, seasonId: season.id, type: "STREAK", prompt: "Read 20 minutes daily for 7 days",
        answer: { minutes: 20, days: 7 }, points: 75, dueAt: daysAgo(-4), createdById: kwame.id },
    ],
  });

  console.log("Seeded. Demo login: abena@folio.test / folio-demo");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
