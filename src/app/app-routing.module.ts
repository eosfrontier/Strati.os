import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { GridComponent } from './home-grid/grid.component';
import { AdminGridComponent } from './admin-grid/admin-grid.component';
import { ErrorPageComponent } from './error-page/error-page.component';
import { FobGridComponent } from './fob-grid/fob-grid.component';
import { ShuttleGridComponent } from './shuttle-grid/shuttle-grid.component';

const routes: Routes = [
  { path: 'home', component: GridComponent },
  { path: 'admin', component: AdminGridComponent },
  { path: 'fobview', component: FobGridComponent },
  { path: 'shuttles', component: ShuttleGridComponent },
  { path: '', component: GridComponent, pathMatch: 'full' },
  { path: '**', component: ErrorPageComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { useHash: true })],
  exports: [RouterModule]
})
export class AppRoutingModule { }
