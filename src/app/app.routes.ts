import { Routes } from "@angular/router";
import { requireAdmin, requireGuest } from "./guards/auth.guard";

export const routes: Routes = [
  {
    path: "",
    pathMatch: "full",
    canActivate: [requireGuest],
    loadComponent: () => import("./pages/log-in/log-in").then((m) => m.LogIn),
    title: "Sign In",
  },
  {
    // The sidebar and header, around the pages of signed-in admins.
    path: "",
    canActivate: [requireAdmin],
    loadComponent: () =>
      import("./components/layout/layout").then((m) => m.Layout),
    children: [
      {
        path: "dashboard",
        loadComponent: () =>
          import("./pages/dashboard/dashboard").then((m) => m.Dashboard),
        title: "Dashboard",
      },
      {
        path: "users",
        loadComponent: () =>
          import("./components/users/users").then((m) => m.Users),
        title: "Users",
      },
      {
        path: "admins",
        loadComponent: () =>
          import("./components/admins/admins").then((m) => m.Admins),
        title: "Admins",
      },
      {
        path: "customers",
        loadComponent: () =>
          import("./components/customers/customers").then((m) => m.Customers),
        title: "Customers",
      },
      {
        path: "providers",
        loadComponent: () =>
          import("./components/providers/providers").then((m) => m.Providers),
        title: "Providers",
      },
      {
        path: "categories",
        loadComponent: () =>
          import("./components/categories/categories").then((m) => m.Categories),
        title: "Categories & Services",
      },
      {
        path: "reports",
        loadComponent: () =>
          import("./components/reports/reports").then((m) => m.Reports),
        title: "Problem Reports",
      },
      {
        path: "payments",
        loadComponent: () =>
          import("./components/payments/payments").then((m) => m.Payments),
        title: "Payments",
      },
      {
        path: "refunds",
        loadComponent: () =>
          import("./components/refunds/refunds").then((m) => m.Refunds),
        title: "Fees to send back",
      },
      {
        path: "roles",
        loadComponent: () =>
          import("./components/roles/roles").then((m) => m.Roles),
        title: "Roles & Permissions",
      },
      {
        path: "audit-logs",
        loadComponent: () =>
          import("./components/audit-logs/audit-logs").then((m) => m.AuditLogs),
        title: "Audit Logs",
      },
      {
        path: "settings",
        loadComponent: () =>
          import("./components/settings/settings").then((m) => m.Settings),
        title: "Settings",
      },
      {
        path: "profile",
        loadComponent: () =>
          import("./pages/profile/profile").then((m) => m.Profile),
        title: "My Profile",
      },
    ],
  },
  {
    path: "**",
    loadComponent: () =>
      import("./pages/error-404/error-404").then((m) => m.Error404),
  },
];
