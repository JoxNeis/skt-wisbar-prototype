// Receives the sign-in form and the persona switch from the views. Like the backend controllers, a controller
// only checks the input format and calls one service method; the business rules are in the services.
import { authenticationService, type CurrentUser, type Persona } from '@/services/authentication/AuthenticationService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { CurrentUser, Persona };

export class AuthenticationController {
  login(form: { username: unknown; password: unknown }): Promise<CurrentUser> {
    return authenticationService.login(V.requireText(form.username, 'username'), V.requireText(form.password, 'password'));
  }

  loginAs(userId: unknown): Promise<CurrentUser> {
    return authenticationService.loginAs(V.parseId(userId, 'userId'));
  }

  switchLocation(locationId: unknown): Promise<CurrentUser> {
    return authenticationService.switchLocation(V.parseId(locationId, 'locationId'));
  }

  resetDemo(): Promise<CurrentUser> {
    return authenticationService.resetDemo();
  }

  logout(): Promise<void> {
    return authenticationService.logout();
  }

  current(): Promise<CurrentUser | null> {
    return authenticationService.current();
  }

  personas(): Promise<Persona[]> {
    return authenticationService.personas();
  }
}

export const authenticationController = new AuthenticationController();
