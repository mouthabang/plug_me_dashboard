import { inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../environments/environment";

export interface Permission {
  id: string;
  name: string;
  description: string | null;
  created_at: Date;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  created_at: Date;
}

export interface RoleDetail extends Role {
  permissions: Permission[];
}

@Injectable({ providedIn: "root" })
export class RolesApi {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}roles`;
  private permissionsUrl = `${environment.apiUrl}permissions`;

  listRoles() {
    return this.http.get<Role[]>(this.baseUrl);
  }

  getRole(id: string) {
    return this.http.get<RoleDetail>(`${this.baseUrl}/${id}`);
  }

  getRolePermissions(id: string) {
    return this.http.get<Permission[]>(`${this.baseUrl}/${id}/permissions`);
  }

  grantPermission(roleId: string, permissionId: string) {
    return this.http.post(`${this.baseUrl}/${roleId}/permissions`, {
      permission_id: permissionId,
    });
  }

  revokePermission(roleId: string, permissionId: string) {
    return this.http.delete(
      `${this.baseUrl}/${roleId}/permissions/${permissionId}`
    );
  }

  listPermissions() {
    return this.http.get<Permission[]>(this.permissionsUrl);
  }

  getPermission(id: string) {
    return this.http.get<Permission>(`${this.permissionsUrl}/${id}`);
  }
}
