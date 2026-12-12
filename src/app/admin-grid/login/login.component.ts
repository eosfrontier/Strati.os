import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { AuthService } from '../../shared/services/auth.service';
import { ValidatorService } from '../../shared/services/form/validator.service';
import { FormGroup, FormControl, Validators, AbstractControl } from '@angular/forms';
import { AdminMenuService } from '../admin-menu.service';
import { faLock, faBackspace } from '@fortawesome/free-solid-svg-icons';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('loginInput', { static: false }) loginInput: ElementRef<HTMLInputElement>;

  loginForm: FormGroup;
  submitAttempted: boolean;
  readonly keypadDigits: string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  private focusTimer: number = null;

  faLock = faLock;
  faBackspace = faBackspace;

  constructor(
    private authService: AuthService,
    private validatorService: ValidatorService,
    private adminRouter: AdminMenuService
  ) { }

  ngOnInit() {
    this.submitAttempted = false;
    this.loginForm = this.generateForm();
  }

  ngAfterViewInit(): void {
    this.focusLoginInput();
    this.focusTimer = window.setTimeout(() => {
      this.focusTimer = null;
      this.focusLoginInput();
    }, 0);
  }

  fieldCss(field: any): {} {
    return this.validatorService.displayFieldCss(field);
  }

  isValid(field: any): boolean {
    return this.validatorService.isFieldValid(field);
  }

  get login(): AbstractControl {
    return this.loginForm.controls.login;
  }

  focusLoginInput(): void {
    if (this.loginInput && this.loginInput.nativeElement) {
      const inputEl = this.loginInput.nativeElement;
      inputEl.focus();
      const length = inputEl.value ? inputEl.value.length : 0;
      if (typeof inputEl.setSelectionRange === 'function') {
        try {
          inputEl.setSelectionRange(length, length);
        } catch (e) {
          // Ignore on input elements that do not support selection ranges
        }
      }
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const allowedKeys = [
      'Enter', 'Backspace', 'Delete', 'Tab', 'Escape',
      'ArrowLeft', 'ArrowRight', 'Home', 'End'
    ];
    if (allowedKeys.indexOf(event.key) !== -1) {
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  onInputChange(): void {
    const raw = this.getCurrentCodeString();
    const digitsOnly = raw.replace(/\D+/g, '');
    if (digitsOnly !== raw) {
      this.login.setValue(digitsOnly);
    }
    this.submitAttempted = false;
  }

  appendDigit(digit: string): void {
    if (!/^[0-9]$/.test(digit)) {
      return;
    }
    const nextValue = this.getCurrentCodeString().replace(/\D+/g, '') + digit;
    this.login.setValue(nextValue);
    this.login.markAsDirty();
    this.submitAttempted = false;
    this.focusLoginInput();
  }

  backspace(): void {
    const current = this.getCurrentCodeString().replace(/\D+/g, '');
    const nextValue = current.slice(0, -1);
    this.login.setValue(nextValue);
    this.login.markAsDirty();
    this.submitAttempted = false;
    this.focusLoginInput();
  }

  clearCode(): void {
    this.login.setValue('');
    this.login.markAsPristine();
    this.login.markAsUntouched();
    this.submitAttempted = false;
    this.focusLoginInput();
  }

  onSubmit(): void {
    const codeString = this.getCurrentCodeString().trim();
    if (!codeString || !/^\d+$/.test(codeString)) {
      this.submitAttempted = true;
      this.focusLoginInput();
      return;
    }
    const loginSuccess = this.authService.setAuthStatus(Number(codeString));
    if (loginSuccess) {
      this.adminRouter.setSelectedMenuItem(this.adminRouter.getPostLoginMenuItem());
    } else {
      this.submitAttempted = true;
      this.focusLoginInput();
    }
  }

  private getCurrentCodeString(): string {
    const value = this.login ? this.login.value : '';
    return value !== null && value !== undefined ? String(value) : '';
  }

  private generateForm(): FormGroup {
    const formGroup = new FormGroup({
      login: new FormControl('', [Validators.required, Validators.pattern(/^\d+$/)])
    });
    return formGroup;
  }

  ngOnDestroy() {
    if (this.focusTimer !== null) {
      clearTimeout(this.focusTimer);
      this.focusTimer = null;
    }
  }

}
