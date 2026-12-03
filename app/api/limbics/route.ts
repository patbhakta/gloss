import { createLimbic, listLimbics } from "@/lib/limbic-registry";

export async function GET() {
  try {
    const limbics = await listLimbics();
    return Response.json({ limbics }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: "Could not list limbics." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { name?: string; voice?: string };
    if (!body?.name || !body.name.trim()) {
      return Response.json({ error: "Give your limbic a name." }, { status: 400 });
    }
    const limbic = await createLimbic(body.name, body.voice || "");
    return Response.json({ limbic }, { status: 201 });
  } catch (e) {
    return Response.json({ error: "Could not create the limbic." }, { status: 500 });
  }
}
