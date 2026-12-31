import { skipGlobalErrorDialog } from '../interceptors/http-error.context';
import { answerWithin } from '../utils/answer-within';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/** The change may have been made although no answer came, so the old password or the code may be refused at a second try. */
const MAYBE_CHANGED = 'The server did not answer. Your password may already have been changed: go back to sign in and try the new one first.';

/** Every call here gives up after a while (`answerWithin`), so the sign-in page never waits for good (LOGIN-02). */
@Injectable({
  providedIn: 'root'
})
export class LoginService {
  private http = inject(HttpClient);


  /**
   * Signs in.
   *
   * The credentials go in the request body. They used to be path segments
   * (`/Login/{email}&{password}`), which put the password in the URL - recorded
   * by IIS, by any proxy in front of the API, and in browser history.
   *
   * withCredentials lets the browser keep the refresh token the API sets as an
   * HttpOnly cookie. The token is never in the response body, so nothing long-lived
   * is ever written to localStorage, where any script on the page could read it.
   */
  adminLogin(loginDetails:any){
    const url = `${environment.backendAPIURL}/Login`;

    return this.http.post(url, {
      username: loginDetails.email,
      password: loginDetails.password
    }, { context: skipGlobalErrorDialog(), withCredentials: true }).pipe(answerWithin());
  }

  /**
   * Forgot password, step 1: the API emails a 6-digit code to the account's address. It answers the same
   * whether or not the account exists, so the screen can only say "if it exists, a code is on its way".
   */
  requestResetCode(login: string) {
    return this.http.post<{ message: string }>(`${environment.backendAPIURL}/Login/forgot`, { login }, { context: skipGlobalErrorDialog() })
      .pipe(answerWithin('The server did not answer. If a code arrives by email, you can use it. Otherwise try again in a few minutes.'));
  }

  /**
   * Choosing your own password straight after signing in with one an administrator set. The sign-in's token is sent as it is: it is
   * not saved anywhere first, and it opens nothing but this call.
   */
  chooseOwnPassword(token: string, userId: number, currentPassword: string, newPassword: string) {
    return this.http.post(`${environment.backendAPIURL}/resetpassword`, { userId, currentPassword, newPassword },
      { headers: { Authorization: `Bearer ${token}` }, context: skipGlobalErrorDialog() }).pipe(answerWithin(MAYBE_CHANGED));
  }

  /** Two-step sign-in, step 2: the challenge from the password step and the authenticator code, or a recovery code. */
  twoFactor(challenge: string, code: string | null, recoveryCode: string | null) {
    return this.http.post(`${environment.backendAPIURL}/Login/two-factor`, { challenge, code, recoveryCode },
      { context: skipGlobalErrorDialog(), withCredentials: true }).pipe(answerWithin());
  }

  /** Forgot password, step 2: the code from the email and the new password. Ends every other session. */
  resetWithCode(login: string, code: string, newPassword: string) {
    return this.http.post(`${environment.backendAPIURL}/Login/reset`, { login, code, newPassword }, { context: skipGlobalErrorDialog() })
      .pipe(answerWithin(MAYBE_CHANGED));
  }
}
