import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { 
  IonContent, 
  IonGrid, 
  IonRow, 
  IonCol, 
  IonCard, 
  IonCardHeader, 
  IonIcon, 
  IonCardTitle, 
  IonCardContent,
  IonButton,
  IonBadge
} from '@ionic/angular/standalone';
import { AppHeaderComponent } from "src/app/components/app-header/app-header.component";
import { AuthService } from 'src/app/services/auth';
import { ContextoSelectorComponent } from 'src/app/components/contexto-selector/contexto-selector.component';
import { addIcons } from 'ionicons';
import { peopleOutline, scanOutline, logOutOutline, timeOutline, cashOutline, calendarOutline, todayOutline, keyOutline } from 'ionicons/icons';

@Component({
  selector: 'app-home-supervisor',
  templateUrl: './home-supervisor.page.html',
  styleUrls: ['./home-supervisor.page.scss'],
  standalone: true,
  imports: [
    IonContent, IonGrid, IonRow, IonCol, IonCard, IonCardHeader, 
    IonIcon, IonCardTitle, IonCardContent, IonButton, IonBadge,
    CommonModule, FormsModule, RouterModule, AppHeaderComponent, ContextoSelectorComponent
  ]
})
export class HomeSupervisorPage implements OnInit {

  nombreSupervisor: string = '';
  puestoSupervisor: string = '';
  sucursalId: string = '';
  esAdministrador = false;

  constructor(private authService: AuthService, private router: Router) {
    // ✨ Registramos los iconos específicos para la operación del supervisor
    addIcons({peopleOutline,timeOutline,cashOutline,scanOutline,logOutOutline,calendarOutline,todayOutline,keyOutline});
  }

  ngOnInit() {
    // Extraemos la información de la sesión inyectada en el login
    this.nombreSupervisor = localStorage.getItem('admin_user') || 'Supervisor';
    this.sucursalId = this.authService.getSucursalId() || '';
    
    this.esAdministrador = this.authService.esAdministrador();
    const alcances = this.authService.getAlcances();
    this.puestoSupervisor = this.esAdministrador
      ? 'Administrador'
      : alcances.length > 1
        ? `Supervisor · ${alcances.length} alcances`
        : alcances[0]?.sucursal_id === null
          ? 'Supervisor de Empresa'
          : 'Supervisor de Sucursal';
  }

  cerrarSesion() {
    this.authService.logout();
  }
}