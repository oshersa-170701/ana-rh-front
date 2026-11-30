import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FiltroEstado } from 'src/app/utils/filtro-personas';

/**
 * Búsqueda + filtro Activos / Inactivos / Todos. Uso:
 *   <app-filtro-busqueda [(texto)]="busqueda" [(estado)]="estado" placeholder="Buscar colaborador" />
 */
@Component({
  selector: 'app-filtro-busqueda',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="filtro">
      <label class="buscar">
        <span class="sr-only">Buscar</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input
          type="search"
          [ngModel]="texto()"
          (ngModelChange)="texto.set($event)"
          [placeholder]="placeholder()"
          [attr.aria-label]="placeholder()"
          autocomplete="off"
        />
      </label>
      @if (mostrarEstado()) {
        <select [ngModel]="estado()" (ngModelChange)="estado.set($event)" aria-label="Estado">
          <option value="activos">{{ etiquetas().activos }}</option>
          <option value="inactivos">{{ etiquetas().inactivos }}</option>
          <option value="todos">Todos</option>
        </select>
      }
      @if (total() !== null) {
        <span class="total">{{ total() }} resultado{{ total() === 1 ? '' : 's' }}</span>
      }
    </div>
  `,
  styles: [`
    :host { display: block; margin: 0 0 14px; }
    .filtro { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .buscar {
      flex: 1 1 240px; min-width: 0; display: flex; align-items: center; gap: 8px;
      height: 40px; padding: 0 12px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff;
    }
    .buscar:focus-within { border-color: #1e40af; }
    .buscar svg { width: 18px; height: 18px; flex: 0 0 auto; fill: none; stroke: #64748b; stroke-width: 2; stroke-linecap: round; }
    .buscar input {
      flex: 1; min-width: 0; border: none; outline: none; background: transparent;
      font-family: inherit; font-size: 0.92rem; color: #0f172a;
    }
    select {
      height: 40px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 0 10px;
      background: #fff; color: #0f172a; font-family: inherit; font-size: 0.92rem;
    }
    select:focus { outline: none; border-color: #1e40af; }
    .total { font-size: 0.8rem; color: #64748b; white-space: nowrap; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  `],
})
export class FiltroBusquedaComponent {
  texto = model('');
  estado = model<FiltroEstado>('activos');
  placeholder = input('Buscar por nombre, CURP o puesto');
  mostrarEstado = input(true);
  /** Etiquetas del selector (ej. "Con acceso" / "Suspendidos"). */
  etiquetas = input<{ activos: string; inactivos: string }>({ activos: 'Activos', inactivos: 'Inactivos' });
  /** Cantidad de resultados a mostrar (null = no mostrar). */
  total = input<number | null>(null);
}
