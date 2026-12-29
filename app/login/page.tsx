import { Suspense } from "react";
import AuthForm from "@/app/auth-form";

export default function LoginPage() {
  return <Suspense fallback={<main className="min-h-screen bg-slate-950" />}><AuthForm mode="login" /></Suspense>;
}
