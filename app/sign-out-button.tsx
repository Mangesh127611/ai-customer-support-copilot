export default function SignOutButton() {
  return (
    <form action="/api/auth/signout" method="post">
      <button className="w-full rounded-xl border border-slate-700 px-4 py-3 text-left text-sm text-slate-300 transition hover:border-slate-500 hover:bg-slate-800 hover:text-white">
        Sign out
      </button>
    </form>
  );
}
