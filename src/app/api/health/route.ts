export function GET() {
  return Response.json({
    status: "ok",
    roll_no: process.env.ROLL_NO ?? "YOUR_ROLL_NUMBER",
    problem: 3,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
  });
}
