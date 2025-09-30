import {
  Component,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { Router, NavigationStart, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { KeycloakService } from 'keycloak-angular';

import { LoadingBarService } from './../../services/loading-bar.service';
import { UserService } from '../../../service/user.service';
import { DateTime, Duration } from 'luxon';
@Component({
  selector: 'shrd-base-wrapper',
  templateUrl: './base-wrapper.component.html',
  styleUrls: ['./base-wrapper.component.scss'],
})
export class BaseWrapperComponent implements OnInit, OnDestroy {
  private _sessionInterval: any;

  @Input() title: string;
  @Input() basePath: string;

  public tokenDuration!: ReturnType<typeof Duration.fromObject>;
  private subs$: Subscription[] = [];

  constructor(
    private router: Router,
    public keycloak: KeycloakService,
    public userService: UserService,
    public loading: LoadingBarService
  ) {
    this.subs$.push(
      this.router.events
        .pipe(
          filter(
            (e) => e instanceof NavigationStart || e instanceof NavigationEnd
          )
        )
        .subscribe((e) => {
          if (e instanceof NavigationStart) {
            this.loading.start();
          } else {
            this.loading.end();
          }
        })
    );

    this.refreshTokenTime();
  }

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.subs$.forEach((sub$) => sub$.unsubscribe());
    clearInterval(this._sessionInterval);
  }

  handleLogout(): void {
    clearInterval(this._sessionInterval);

    this.keycloak.logout();
  }

  showBtnCadastrar(): boolean {
    if (
      !this.userService.user?.roles ||
      this.userService.user?.roles.indexOf('ROLE_crud-indicadores') < 0
    ) {
      return false;
    }

    return true;
  }

  handleUserName(): string {
    return (
      this.userService.user?.nome
        .split(' ')
        .map(
          (name: string) =>
            `${name[0].toUpperCase()}${name.slice(1).toLowerCase()}`
        )
        .concat('-')
        .concat(this.userService.user.organizacao.sigla || '?')
        .join(' ') || 'Usuário não identificado'
    );
  }

  refreshTokenTime(): void {
    if (
      !this.tokenDuration ||
      Math.round(this.tokenDuration.as('minutes')) <= 35
    ) {
      this.keycloak.updateToken(-1).then((refreshed) => {
        if (refreshed) {
          const kc = this.keycloak.getKeycloakInstance();
          const currentTime = DateTime.now().toSeconds();
          const diffTime = kc.tokenParsed.exp + kc.timeSkew - currentTime;
          const interval = 1000;

          this.tokenDuration = Duration.fromObject({ seconds: diffTime });

          if (diffTime > 0) {
            if (this._sessionInterval) clearInterval(this._sessionInterval);

            this._sessionInterval = setInterval(() => {
              if (this.keycloak.isTokenExpired()) {
                this.handleLogout();
              }
              this.tokenDuration = this.tokenDuration.minus({
                milliseconds: interval,
              });
            }, interval);
          }
        }
      });
    }
  }

  public getHumanizedTokenDuration(): string {
    if (!this.tokenDuration) return '0s';

    const dur = this.tokenDuration.shiftTo('hours', 'minutes', 'seconds');
    const parts: string[] = [];

    if (dur.hours) parts.push(`${dur.hours}h`);
    if (dur.minutes) parts.push(`${dur.minutes}m`);
    if (dur.seconds) parts.push(`${Math.floor(dur.seconds)}s`);

    return parts.join(' ') || '0s';
  }

  @HostListener('document:click')
  handleOutsideClick(el: HTMLElement) {
    this.refreshTokenTime();
  }
}
