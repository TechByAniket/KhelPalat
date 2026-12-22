import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Info, Lock, Mail, User as UserIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { getDefaultHomeRoute } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { ApiError } from "@/services/api";
import type { UserRole } from "@/types";

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(6, "Password must be at least 6 characters").max(100),
    confirmPassword: z.string().min(1, "Please confirm your password"),
    role: z.enum(["ADMIN", "AUCTIONEER", "TEAM_OWNER", "VIEWER"]),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const roleOptions: Array<{ value: UserRole; label: string; hint: string }> = [
  { value: "ADMIN", label: "Organizer / Admin", hint: "Create & run leagues" },
  { value: "AUCTIONEER", label: "Auctioneer", hint: "Conduct live bidding" },
  { value: "TEAM_OWNER", label: "Team Owner", hint: "Manage team & bid" },
  { value: "VIEWER", label: "Viewer", hint: "Watch live auctions" },
];

export function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      role: "ADMIN",
    },
  });

  const selectedRole = watch("role");

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const user = await registerUser({
        name: values.name,
        email: values.email,
        password: values.password,
        role: values.role,
      });
      toast.success("Account created successfully");
      navigate(getDefaultHomeRoute(user.role), { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to create account. Please try again.";
      setServerError(message);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Register an account first. Joining an existing league happens separately."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            to="/login"
            className="font-semibold text-kp-text underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="flex items-start gap-2.5 rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2.5 text-xs text-kp-text-secondary">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-kp-text-muted" />
          <span>
            Creating an account does not automatically enroll you in a league. League
            organizers add members or assign team owners by email after signup.
          </span>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-lg border border-kp-red/30 bg-kp-red-bg px-3.5 py-2.5 text-xs font-medium text-kp-red"
          >
            {serverError}
          </div>
        )}

        <Input
          label="Full name"
          type="text"
          autoComplete="name"
          placeholder="Virat Sharma"
          leftIcon={<UserIcon className="h-4 w-4" />}
          error={errors.name?.message}
          {...register("name")}
        />

        <Input
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@league.com"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          {...register("email")}
        />

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-kp-text-secondary">
            Account role
          </span>
          <div className="grid grid-cols-2 gap-2">
            {roleOptions.map((opt) => {
              const active = selectedRole === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setValue("role", opt.value, { shouldValidate: true })}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left transition-colors duration-150",
                    active
                      ? "border-kp-border-hover bg-kp-surface-hover text-kp-text"
                      : "border-kp-border bg-kp-surface-muted text-kp-text-secondary hover:border-kp-border-strong"
                  )}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-kp-text-muted">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Minimum 6 characters"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.password?.message}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="text-kp-text-muted hover:text-kp-text transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          }
          {...register("password")}
        />

        <Input
          label="Confirm password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Re-enter your password"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
