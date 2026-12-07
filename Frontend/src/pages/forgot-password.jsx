import { useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Please enter your work email");
      return;
    }
    setSubmitting(true);
    try {
      await axiosInstance.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to send reset request");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#FBFBFA] dark:bg-[#191919] text-[#1F1F1F] dark:text-[#EDEDED] flex flex-col justify-between px-4 py-6">
      <header className="w-full max-w-5xl mx-auto flex items-center">
        <div className="flex items-center gap-2.5 select-none">
          <div className="h-7 w-7 rounded-md bg-[#191919] dark:bg-[#EDEDED] text-white dark:text-[#191919] flex items-center justify-center text-sm font-bold tracking-tight">
            W
          </div>
          <span className="text-[15px] font-semibold tracking-tight">WorkHub</span>
        </div>
      </header>

      <section className="w-full max-w-[360px] mx-auto my-auto py-8">
        {sent ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="h-9 w-9 mx-auto text-[#1F1F1F] dark:text-[#EDEDED]" strokeWidth={1.6} />
            <h1 className="text-[20px] font-semibold tracking-tight">Check your email</h1>
            <p className="text-[13px] text-[#737373] dark:text-[#9B9B9B] leading-relaxed">
              If an account exists for <span className="font-medium text-[#1F1F1F] dark:text-white">{email}</span>, password reset instructions have been sent.
            </p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-1.5 text-[13px] font-medium text-[#1F1F1F] dark:text-[#EDEDED] underline underline-offset-4 pt-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to log in
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-6">
              <h1 className="text-[22px] font-semibold tracking-tight">Reset password</h1>
              <p className="text-[13px] text-[#737373] dark:text-[#9B9B9B] mt-1">
                Enter your work email and we will send reset instructions.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-[12px] font-medium text-[#5C5C5C] dark:text-[#A3A3A3] mb-1">
                  Work email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your work email"
                  autoComplete="email"
                  className="w-full h-10 px-3 rounded-lg border border-[#E5E5E3] dark:border-[#2F2F2F] bg-white dark:bg-[#202020] text-[13.5px] placeholder:text-[#A3A3A3] outline-none focus:border-[#191919] dark:focus:border-[#737373] transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded-lg bg-[#191919] hover:bg-[#2F2F2F] dark:bg-[#EDEDED] dark:hover:bg-white text-white dark:text-[#191919] text-[13.5px] font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Sending..." : "Send reset instructions"}
              </button>
            </form>

            <div className="mt-5 text-center">
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-[12.5px] text-[#737373] hover:text-[#1F1F1F] dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to log in
              </Link>
            </div>
          </>
        )}
      </section>

      <footer className="text-center text-[11.5px] text-[#8C8C8C]">
        WorkHub Enterprise Workspace
      </footer>
    </main>
  );
};

export default ForgotPasswordPage;
