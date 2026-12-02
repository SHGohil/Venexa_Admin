import { Component, OnInit, ChangeDetectionStrategy } from "@angular/core";
import { FormBuilder, Validators, FormGroup } from "@angular/forms";
import { Router } from "@angular/router";
import {LoginService} from '../../shared/services/login.service'
import { PermissionService } from '../../shared/services/permission.service';
import Swal from 'sweetalert2';

@Component({
    selector: "app-login",
    templateUrl: "./login.component.html",
    styleUrls: ["./login.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class LoginComponent implements OnInit {
  public newUser = false;
  // public user: firebase.User;
  public loginForm: FormGroup;
  public show: boolean = false
  public errorMessage: any;

  constructor(private fb: FormBuilder, public router: Router,public loginservice:LoginService, private permissions: PermissionService) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required]],
      password: ['', Validators.required],
    });
  }

  ngOnInit() {}

  login() {
      let user = {
        email: this.loginForm.value["email"],
        password: this.loginForm.value["password"],
        // name: "test user",
      };

      this.loginservice.adminLogin(user).subscribe(apidata=>{

        // The refresh token is an HttpOnly cookie now; drop it here too in case an older API still sends it in the body.
        const saved: any = { ...(apidata as any) };
        delete saved.refreshToken;
        localStorage.setItem("user", JSON.stringify(saved));
        // Load what this person may do before leaving the login page: the route guards read it, and
        // without it every screen looks forbidden and the user lands on the fallback page.
        this.permissions.load().then(() => this.router.navigateByUrl(this.permissions.homePath()));
      },
      error => {
         
         console.error('Error during login:', error);
         Swal.fire({
          icon: 'error',
          title: 'Oops...',
          text: "Please check the login credentials",
          
        });
      })
    
  }

  showPassword(){
    this.show = !this.show
  }
}
