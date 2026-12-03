import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { LoginComponent } from './login.component';
import { AuthService } from '../../shared/services/auth.service';
import { ValidatorService } from '../../shared/services/form/validator.service';
import { AdminMenuService } from '../admin-menu.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: AuthService;
  let adminMenuService: AdminMenuService;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, FontAwesomeModule],
      declarations: [LoginComponent],
      providers: [AuthService, ValidatorService, AdminMenuService],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  }));

  beforeEach(() => {
    authService = TestBed.inject(AuthService);
    adminMenuService = TestBed.inject(AdminMenuService);
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should automatically focus the login input box on load', () => {
    const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('input#login');
    expect(inputEl).toBeTruthy();
    expect(document.activeElement).toBe(inputEl);
  });

  it('should render a touchscreen numeric keypad with digits 0-9, Clear, and Backspace and authenticate via keypad', () => {
    adminMenuService.setSelectedMenuItem('shuttleView');
    spyOn(adminMenuService, 'setSelectedMenuItem').and.callThrough();

    const keys: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.keypad__key'));
    expect(keys.length).toEqual(12);
    expect(keys.every(btn => btn.type === 'button')).toBeTruthy();

    const findKey = (label: string) => keys.find(btn => btn.textContent.trim() === label);
    const clearBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.keypad__key--clear');
    const backspaceBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.keypad__key--backspace');
    const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('input#login');

    // Enter 34479 via keypad, fix typo with backspace, then enter 1
    ['3', '4', '4', '7', '9'].forEach(d => findKey(d).click());
    fixture.detectChanges();
    expect(component.login.value).toEqual('34479');
    expect(document.activeElement).toBe(inputEl);

    backspaceBtn.click();
    fixture.detectChanges();
    expect(component.login.value).toEqual('3447');

    findKey('1').click();
    fixture.detectChanges();
    expect(component.login.value).toEqual('34471');
    expect(component.loginForm.valid).toBeTruthy();

    // Clear resets input without error
    clearBtn.click();
    fixture.detectChanges();
    expect(component.login.value).toEqual('');
    expect(component.loginForm.valid).toBeFalsy();

    // Enter full valid code via keypad and submit
    ['3', '4', '4', '7', '1'].forEach(d => findKey(d).click());
    fixture.detectChanges();
    component.onSubmit();

    expect(component.submitAttempted).toBeFalsy();
    expect(adminMenuService.setSelectedMenuItem).toHaveBeenCalledWith('shuttleView');
  });

  it('should allow entering digits via keyboard, block non-digit keys, allow Enter, and handle failed login', () => {
    const inputEl: HTMLInputElement = fixture.nativeElement.querySelector('input#login');

    const letterEvent = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
    component.onKeyDown(letterEvent);
    expect(letterEvent.defaultPrevented).toBeTruthy();

    const digitEvent = new KeyboardEvent('keydown', { key: '5', cancelable: true });
    component.onKeyDown(digitEvent);
    expect(digitEvent.defaultPrevented).toBeFalsy();

    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    component.onKeyDown(enterEvent);
    expect(enterEvent.defaultPrevented).toBeFalsy();

    // Sanitize pasted non-numeric input
    component.login.setValue('12a34');
    component.onInputChange();
    expect(component.login.value).toEqual('1234');

    // Wrong code sets submitAttempted and retains focus in input
    component.onSubmit();
    fixture.detectChanges();
    expect(component.submitAttempted).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Login failed. Please try again.');
    expect(document.activeElement).toBe(inputEl);

    // Editing clears submitAttempted
    component.appendDigit('0');
    expect(component.submitAttempted).toBeFalsy();

    // Correct keyboard entry authenticates
    spyOn(authService, 'setAuthStatus').and.callThrough();
    component.login.setValue('34471');
    component.onSubmit();
    expect(authService.setAuthStatus).toHaveBeenCalledWith(34471);
  });
});
