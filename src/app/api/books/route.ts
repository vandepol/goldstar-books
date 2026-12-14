import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { BookRequestSchema } from '@/lib/schema';
import { generateBook } from '@/lib/text/generate';
import { canIllustrate, illustrateBook } from '@/lib/art/illustrate';

export async function GET(request: Request) {
  const user = await requireUser();
  const childId = new URL(request.url).searchParams.get('childId');
  const books = await db.book.findMany({
    where: { child: { ownerId: user.id, ...(childId ? { id: childId } : {}) } },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, title: true, subtitle: true, levelId: true,
      degraded: true, createdAt: true, childId: true,
    },
  });
  return NextResponse.json({ books });
}

/**
 * Generate and save. Note this returns the validator's report alongside the
 * book — the adult is shown exactly how the book measured up rather than being
 * asked to trust it, which is the difference between a tool a teacher will use
 * and a novelty.
 */
export async function POST(request: Request) {
  const user = await requireUser();
  const parsed = BookRequestSchema.safeParse(await request.json());
  if (!parsed.success) {
    // Say what to fix in words an adult can act on, not a stack trace.
    const issue = parsed.error.issues[0];
    const [field, index, sub] = issue.path;
    const message =
      field === 'characters' && sub === 'name' && issue.code === 'too_big'
        ? `Character ${Number(index) + 1}'s name is too long — keep each name to ${issue.maximum} letters, separated by commas.`
        : `Please check "${issue.path.join(' ') || 'the form'}": ${issue.message}`;
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const input = parsed.data;

  const child = await db.child.findFirst({
    where: { id: input.childId, ownerId: user.id },
  });
  if (!child) return NextResponse.json({ error: 'No such child' }, { status: 404 });

  // The child's saved interests and avoid-list always apply, on top of anything
  // typed into this particular request.
  const merged = {
    ...input,
    interests: [...new Set([...JSON.parse(child.interests), ...input.interests])] as string[],
    avoid: [...new Set([...JSON.parse(child.avoid), ...input.avoid])] as string[],
  };

  const { book, report, attempts, degraded } = await generateBook(merged, child.name);

  // Real pictures for this book, painted now so the first read has them.
  // Failures degrade to the drawn scenes; the words are never held hostage.
  if (merged.illustrate && canIllustrate()) {
    await illustrateBook(book, book.id, child.id);
  }

  const saved = await db.book.create({
    data: {
      childId: child.id,
      title: book.title,
      subtitle: book.subtitle,
      levelId: book.levelId,
      setting: book.setting,
      content: JSON.stringify(book),
      report: JSON.stringify(report),
      attempts,
      degraded,
    },
  });

  return NextResponse.json({ id: saved.id, book, report, attempts, degraded }, { status: 201 });
}
