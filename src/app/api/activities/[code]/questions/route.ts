import { addQuestion, clearQuestions, getAdminSnapshot, type QuestionInput } from '@/controllers/activityController';
import { notifyActivityChanged } from '@/controllers/liveController';
import { fail, ok, readJson, requireAdmin } from '@/controllers/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const activity = await requireAdmin(request, code);
    await addQuestion(activity, await readJson<QuestionInput>(request));
    await notifyActivityChanged(code);
    return ok(await getAdminSnapshot(activity), 201);
  } catch (error) {
    return fail(error);
  }
}

/** Vacia el banco entero. Devuelve cuantas borro junto con la actividad. */
export async function DELETE(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const activity = await requireAdmin(request, code);
    const { removed } = await clearQuestions(activity);
    await notifyActivityChanged(code);
    return ok({ removed, activity: await getAdminSnapshot(activity) });
  } catch (error) {
    return fail(error);
  }
}
