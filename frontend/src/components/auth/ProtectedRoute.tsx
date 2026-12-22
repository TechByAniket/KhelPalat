import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types";

export function getDefaultHomeRoute(role?: UserRole): string {
  switch (role) {
    case "TEAM_OWNER":
      return "/my-team";
    case "AUCTIONEER":
    case "VIEWER":
      return "/auctions";
    case "ADMIN":
    default:
      return "/dashboard";
  }
}

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-kp-bg p-6">
      <div className="w-full max-w-sm space-y-4">
        <Skeleton className="mx-auto h-10 w-36" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function ProtectedRoute({ allowedRoles }: { allowedRoles?: UserRole[] }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDefaultHomeRoute(user.role)} replace />;
  }

  return <Outlet />;
}
