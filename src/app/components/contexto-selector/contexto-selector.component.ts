import { Component, EventEmitter, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService, EmpresaBasica } from 'src/app/services/auth';
import { EmpleadosService } from 'src/app/services/empleados';

/**
 * Empresa y sucursal activas del administrador o del supervisor con alcance
 * de empresa. Todas las pantallas operativas trabajan sobre esta selección
 * (el backend la vuelve a validar contra el alcance del usuario).
 */
@Component({
  selector: 'app-contexto-selector',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './contexto-selector.component.html',
  styleUrls: ['./contexto-selector.component.scss'],
})
export class ContextoSelectorComponent implements OnInit {
  /** Avisa cuando cambia la empresa o sucursal activa. */
  @Output() cambio = new EventEmitter<void>();

  empresas: EmpresaBasica[] = [];
  sucursales: EmpresaBasica[] = [];
  empresaId = '';
  sucursalId = '';
  eligeEmpresa = false;
  eligeSucursal = false;
  /** Ve toda la empresa activa (ofrece "Todas las sucursales"). */
  todaLaEmpresa = false;
  empresaNombre = '';
  sucursalNombre = '';

  constructor(
    private auth: AuthService,
    private empleadosService: EmpleadosService,
  ) {}

  ngOnInit() {
    this.empresas = this.auth.getEmpresas();
    this.eligeEmpresa = this.auth.esOperativo() && this.empresas.length > 1;
    this.leer();
    this.cargarSucursales();
  }

  private leer() {
    this.empresaId = this.auth.getTenantId() || '';
    this.sucursalId = this.auth.getSucursalId() || '';
    this.empresaNombre = this.auth.getEmpresaNombre();
    this.sucursalNombre = this.auth.getSucursalNombre();
  }

  private cargarSucursales() {
    if (!this.empresaId) return;
    const permitidas = this.auth.sucursalesPermitidas(this.empresaId);
    this.todaLaEmpresa = permitidas === null;
    if (permitidas) {
      // Solo las sucursales que supervisa
      this.sucursales = permitidas;
      this.eligeSucursal = permitidas.length > 1;
      return;
    }
    this.eligeSucursal = true;
    this.empleadosService.getSucursalesByTenant(this.empresaId).subscribe({
      next: (s) => (this.sucursales = s.map((x: any) => ({ id: x.id, nombre: x.nombre }))),
      error: () => (this.sucursales = []),
    });
  }

  cambiarEmpresa() {
    const empresa = this.empresas.find((e) => e.id === this.empresaId);
    if (!empresa) return;
    this.auth.setEmpresaActiva(empresa);
    this.leer();
    this.sucursales = [];
    this.cargarSucursales();
    this.cambio.emit();
  }

  cambiarSucursal() {
    const sucursal = this.sucursales.find((s) => s.id === this.sucursalId) ?? null;
    this.auth.setSucursalActiva(sucursal);
    this.leer();
    this.cambio.emit();
  }
}
