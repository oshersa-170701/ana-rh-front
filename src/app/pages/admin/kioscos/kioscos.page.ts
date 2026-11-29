import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { AuthService } from 'src/app/services/auth';
import { Kiosco, KioscosService } from 'src/app/services/kioscos';
import { Sucursal, SucursalesService } from 'src/app/services/sucursales';

@Component({
  selector: 'app-kioscos',
  templateUrl: './kioscos.page.html',
  styleUrls: ['./kioscos.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, AppHeaderComponent],
})
export class KioscosPage implements OnInit {
  esSuperadmin = false;
  cargando = true;
  kioscos: Kiosco[] = [];
  sucursales: Sucursal[] = [];

  nombre = '';
  sucursalId = '';
  creando = false;
  error = '';

  /** Código recién generado: se muestra una sola vez. */
  codigoVisible: { kiosco: string; codigo: string } | null = null;

  constructor(
    private authService: AuthService,
    private kioscosService: KioscosService,
    private sucursalesService: SucursalesService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    // Página exclusiva del superadmin (ruta con superadminGuard)
    this.esSuperadmin = this.authService.getUserRole() === 'superadmin';
    this.sucursalesService.getSucursales().subscribe({ next: (s) => (this.sucursales = s) });
    this.cargar();
  }

  /** Suspende (p. ej. por falta de pago) o reactiva el kiosco; su código no cambia. */
  async cambiarEstado(kiosco: Kiosco) {
    const activar = !kiosco.activo;
    const alerta = await this.alertCtrl.create({
      header: activar ? 'Reactivar kiosco' : 'Suspender kiosco',
      message: activar
        ? `"${kiosco.nombre}" volverá a registrar asistencias con su mismo código.`
        : `"${kiosco.nombre}" dejará de reconocer y registrar asistencias hasta que lo reactives. La tableta conserva su código.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: activar ? 'Reactivar' : 'Suspender',
          cssClass: activar ? '' : 'alert-button-cancel-red',
          handler: () => {
            this.kioscosService.cambiarEstado(kiosco.id, activar).subscribe({
              next: () => {
                this.toast(activar ? 'Kiosco reactivado' : 'Kiosco suspendido', 'success');
                this.cargar();
              },
              error: () => this.toast('No se pudo cambiar el estado', 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  cargar() {
    this.cargando = true;
    this.kioscosService.listar().subscribe({
      next: (k) => {
        this.kioscos = k;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toast('No se pudieron cargar los kioscos', 'danger');
      },
    });
  }

  crear() {
    this.error = '';
    if (!this.nombre.trim()) {
      this.error = 'Ponle un nombre al kiosco.';
      return;
    }
    if (!this.sucursalId) {
      this.error = 'Selecciona la sucursal.';
      return;
    }
    this.creando = true;
    this.kioscosService.crear(this.nombre.trim(), this.sucursalId).subscribe({
      next: ({ kiosco, codigo }) => {
        this.creando = false;
        this.codigoVisible = { kiosco: kiosco.nombre, codigo };
        this.nombre = '';
        this.cargar();
      },
      error: (err) => {
        this.creando = false;
        const m = err?.error?.message;
        this.error = Array.isArray(m) ? m.join('. ') : m || 'No se pudo crear el kiosco.';
      },
    });
  }

  async regenerar(kiosco: Kiosco) {
    const alerta = await this.alertCtrl.create({
      header: 'Generar código nuevo',
      message: `La tableta "${kiosco.nombre}" dejará de funcionar hasta que la actives con el código nuevo. ¿Continuar?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Generar',
          handler: () => {
            this.kioscosService.regenerar(kiosco.id).subscribe({
              next: ({ codigo }) => {
                this.codigoVisible = { kiosco: kiosco.nombre, codigo };
                this.cargar();
              },
              error: () => this.toast('No se pudo generar el código', 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  async eliminar(kiosco: Kiosco) {
    const alerta = await this.alertCtrl.create({
      header: 'Eliminar kiosco',
      message: `La tableta "${kiosco.nombre}" ya no podrá registrar asistencias. Sus checadas anteriores se conservan.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          cssClass: 'alert-button-cancel-red',
          handler: () => {
            this.kioscosService.eliminar(kiosco.id).subscribe({
              next: () => {
                this.toast('Kiosco eliminado', 'success');
                this.cargar();
              },
              error: () => this.toast('No se pudo eliminar el kiosco', 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  async copiar() {
    if (!this.codigoVisible) return;
    try {
      await navigator.clipboard.writeText(this.codigoVisible.codigo);
      this.toast('Código copiado', 'success');
    } catch {
      this.toast('No se pudo copiar; cópialo a mano', 'danger');
    }
  }

  cerrarCodigo() {
    this.codigoVisible = null;
  }

  private async toast(message: string, color: 'success' | 'danger') {
    const t = await this.toastCtrl.create({ message, color, duration: 2000, position: 'top' });
    await t.present();
  }
}
