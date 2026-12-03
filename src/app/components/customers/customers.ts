import { Component } from "@angular/core";
import { Users } from "../users/users";

@Component({
  imports: [Users],
  selector: "app-customers",
  styleUrl: "./customers.scss",
  templateUrl: "./customers.html",
})
export class Customers {}
