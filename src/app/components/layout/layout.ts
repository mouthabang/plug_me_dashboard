import { Component } from "@angular/core";
import { SideBar } from "../side-bar/side-bar";
import { NavBar } from "../nav-bar/nav-bar";
import { RouterOutlet } from "@angular/router";

@Component({
  imports: [RouterOutlet, NavBar, SideBar],
  selector: "app-layout",
  styleUrl: "./layout.scss",
  templateUrl: "./layout.html",
})
export class Layout {}
