import { Component, inject, signal, computed, effect } from "@angular/core";
import { CommonModule } from "@angular/common";
import { HttpClientModule } from "@angular/common/http";
import { RolesApi, Role, Permission, RoleDetail } from "../../services/roles-api";

@Component({
  selector: "app-roles",
  standalone: true,
  imports: [CommonModule, HttpClientModule],
  templateUrl: "./roles.html",
  styleUrl: "./roles.scss",
})
export class Roles {
  private rolesApi = inject(RolesApi);

  roles = signal<Role[]>([]);
  permissions = signal<Permission[]>([]);
  selectedRole = signal<RoleDetail | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);
  showPermissionModal = signal(false);

  selectedRolePermissionIds = computed(() => {
    const role = this.selectedRole();
    return role ? new Set(role.permissions.map((p) => p.id)) : new Set();
  });

  availablePermissions = computed(() => {
    return this.permissions().filter(
      (p) => !this.selectedRolePermissionIds().has(p.id)
    );
  });

  constructor() {
    effect(() => {
      this.loadRoles();
      this.loadPermissions();
    });
  }

  loadRoles(): void {
    this.loading.set(true);
    this.error.set(null);
    this.rolesApi.listRoles().subscribe({
      next: (roles) => {
        this.roles.set(roles);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set("Failed to load roles");
        this.loading.set(false);
      },
    });
  }

  loadPermissions(): void {
    this.rolesApi.listPermissions().subscribe({
      next: (permissions) => {
        this.permissions.set(permissions);
      },
      error: (err) => {
        console.error("Failed to load permissions", err);
      },
    });
  }

  selectRole(role: Role): void {
    this.rolesApi.getRole(role.id).subscribe({
      next: (roleDetail) => {
        this.selectedRole.set(roleDetail);
      },
      error: (err) => {
        this.error.set("Failed to load role details");
      },
    });
  }

  grantPermission(permissionId: string): void {
    const role = this.selectedRole();
    if (!role) return;

    this.rolesApi.grantPermission(role.id, permissionId).subscribe({
      next: () => {
        this.selectRole(role);
      },
      error: (err) => {
        this.error.set("Failed to grant permission");
      },
    });
  }

  revokePermission(permissionId: string): void {
    const role = this.selectedRole();
    if (!role) return;

    this.rolesApi.revokePermission(role.id, permissionId).subscribe({
      next: () => {
        this.selectRole(role);
      },
      error: (err) => {
        this.error.set("Failed to revoke permission");
      },
    });
  }

  closeModal(): void {
    this.showPermissionModal.set(false);
  }

  openPermissionModal(): void {
    this.showPermissionModal.set(true);
  }
}
