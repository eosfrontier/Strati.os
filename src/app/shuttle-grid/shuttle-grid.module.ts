import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { OrderModule } from 'ngx-order-pipe';
import { SharedModule } from '../shared/shared.module';
import { ShuttleGridComponent } from './shuttle-grid.component';
import { ShuttleStatusComponent } from './shuttle-status/shuttle-status.component';

@NgModule({
  declarations: [
    ShuttleGridComponent,
    ShuttleStatusComponent
  ],
  imports: [
    CommonModule,
    SharedModule,
    FontAwesomeModule,
    OrderModule
  ]
})
export class ShuttleGridModule { }
