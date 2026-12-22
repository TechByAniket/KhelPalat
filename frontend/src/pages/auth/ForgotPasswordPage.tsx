import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

type ForgotFormValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setSubmittedEmail(values.email);
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Request password recovery assistance for your KhelPalat account."
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-kp-text-secondary hover:text-kp-text transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      }
    >
      {submittedEmail ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-kp-emerald/30 bg-kp-emerald-bg text-kp-emerald">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[15px] font-semibold text-kp-text">
              Recovery note recorded
            </h2>
            <p className="text-[13px] text-kp-text-secondary">
              Automated email resets are not enabled on this server. Contact your
              league administrator to reset credentials for{" "}
              <span className="font-medium text-kp-text">{submittedEmail}</span>.
            </p>
          </div>
          <Link to="/login" className="block">
            <Button variant="secondary" size="lg" className="w-full">
              Return to sign in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Account email"
            type="email"
            autoComplete="email"
            placeholder="you@league.com"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register("email")}
          />
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
            Request password reset
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
