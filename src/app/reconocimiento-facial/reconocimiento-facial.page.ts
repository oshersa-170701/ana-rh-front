import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonTitle, IonToolbar, ToastController } from '@ionic/angular/standalone';
import { KioscoDispositivoService, SesionKiosco } from '../services/kioscos';
import { ahoraTableta, KioscoOfflineService, nuevoIdCliente } from '../services/kiosco-offline';
import { EmpleadoIdentificado, TipoEvento } from '../models1/empleado.interface';

/** Coincidencias seguidas del mismo empleado antes de mostrarlo. */
const COINCIDENCIAS_REQUERIDAS = 2;
/** Espera tras un rostro no reconocido (evita saturar el backend). */
const PAUSA_TRAS_FALLO_MS = 1500;
/** Espera entre el primer y el segundo intento de confirmación. */
const PAUSA_ENTRE_CONFIRMACIONES_MS = 300;
/** Tras registrar, espera antes de volver a reconocer (la persona sigue frente a la cámara). */
const PAUSA_TRAS_REGISTRO_MS = 4000;

/** Cada cuánto se renueva el padrón (rostros y estado del día) con internet. */
const RENOVAR_PADRON_MS = 10 * 60_000;
/** Cada cuánto se intenta enviar la cola de checadas pendientes. */
const SINCRONIZAR_MS = 20_000;

/** Sin respuesta del servidor (sin internet, servidor caído o tiempo agotado). */
function esFallaDeRed(err: any): boolean {
  return !err || err.status === 0 || err.status === 504 || err.name === 'TimeoutError';
}

/** 403 con codigo KIOSCO_SUSPENDIDO: el superadmin suspendió el kiosco. */
function esSuspension(err: any): boolean {
  return err?.status === 403 && err?.error?.codigo === 'KIOSCO_SUSPENDIDO';
}
import * as faceapi from 'face-api.js';

@Component({
  selector: 'app-reconocimiento-facial',
  templateUrl: './reconocimiento-facial.page.html',
  styleUrls: ['./reconocimiento-facial.page.scss'],
  standalone: true,
  imports: [IonContent, IonHeader, IonTitle, IonToolbar, CommonModule, FormsModule]
})
export class ReconocimientoFacialPage implements OnInit, OnDestroy {
  iaInicializada = false;
  mediaStream: MediaStream | null = null;
  empleadoIdentificado: EmpleadoIdentificado | null = null;
  
  // Controladores de flujo interactivo
  public buscando: boolean = false; 
  private scoreConfianzaActual = 0;
  private timerResetUI: any;
  /** Empleado reconocido en el intento anterior, pendiente de confirmar. */
  private candidato: { id: string; veces: number } | null = null;
  /** Hasta cuándo (ms) no se intenta reconocer (tras un fallo o un registro). */
  private pausaHasta = 0;

  private pausar(ms: number) {
    this.pausaHasta = Date.now() + ms;
  }

  /**
   * Solo muestra al empleado cuando el mismo rostro coincide en
   * COINCIDENCIAS_REQUERIDAS intentos seguidos (reduce falsos positivos).
   */
  private procesarReconocimiento(respuesta: EmpleadoIdentificado | { reconocido: false }) {
    if (!('reconocido' in respuesta) || respuesta.reconocido === false || !('id' in respuesta)) {
      this.candidato = null;
      this.pausar(PAUSA_TRAS_FALLO_MS);
      this.buscando = false;
      return;
    }
    const veces = this.candidato?.id === respuesta.id ? this.candidato.veces + 1 : 1;
    this.candidato = { id: respuesta.id, veces };
    if (veces >= COINCIDENCIAS_REQUERIDAS) {
      this.candidato = null;
      this.empleadoIdentificado = respuesta;
      return; // buscando sigue en true mientras se muestra el panel
    }
    this.pausar(PAUSA_ENTRE_CONFIRMACIONES_MS);
    this.buscando = false;
  }

  @ViewChild('videoElement', { static: true }) videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement', { static: true }) canvasElement!: ElementRef<HTMLCanvasElement>;

  constructor(
    private kiosco: KioscoDispositivoService,
    private offline: KioscoOfflineService,
    private toastCtrl: ToastController
  ) { }

  // ── Modo sin internet ─────────────────────────────────────
  /** false = la última llamada al servidor falló por red: se reconoce y registra en la tableta. */
  enLinea = true;
  pendientes = 0;
  rechazadas = 0;
  sincronizando = false;
  private timers: any[] = [];
  private alCambiarRed = () => {
    if (navigator.onLine) this.sincronizar();
    else this.enLinea = false;
  };

  private actualizarContadores() {
    this.pendientes = this.offline.cola.length;
    this.rechazadas = this.offline.rechazadas.length;
  }

  /** Descarga el padrón de la sucursal (rostros y estado del día). */
  private renovarPadron() {
    this.kiosco.padron().subscribe({
      next: (padron) => {
        this.offline.guardarPadron(padron);
        this.enLinea = true;
      },
      error: (err) => {
        if (esFallaDeRed(err)) this.enLinea = false;
        else if (esSuspension(err)) this.alSuspender();
        else if (err?.status === 401) this.alPerderAutorizacion('El código de este kiosco ya no es válido. Pide uno nuevo al administrador.');
      },
    });
  }

  /** Envía la cola de checadas capturadas sin internet (sin duplicar). */
  sincronizar() {
    const cola = this.offline.cola;
    this.actualizarContadores();
    if (!this.sesionKiosco || this.sincronizando) return;
    if (!cola.length) {
      // Nada que enviar: si estaba sin conexión, prueba si ya volvió
      if (!this.enLinea) this.renovarPadron();
      return;
    }
    this.sincronizando = true;
    this.kiosco.sincronizar(cola).subscribe({
      next: (r) => {
        this.sincronizando = false;
        this.enLinea = true;
        this.offline.aplicarResultados(r.resultados);
        this.actualizarContadores();
        if (r.registradas) this.mostrarToast(`Se enviaron ${r.registradas} checada(s) capturadas sin conexión`, 'success');
        if (r.rechazadas) this.mostrarToast(`${r.rechazadas} checada(s) no se aceptaron; revisa el aviso del kiosco`, 'warning');
        this.renovarPadron();
      },
      error: (err) => {
        this.sincronizando = false;
        if (esFallaDeRed(err)) this.enLinea = false;
        else if (esSuspension(err)) this.alSuspender();
        else if (err?.status === 401) this.alPerderAutorizacion('El código de este kiosco ya no es válido. Pide uno nuevo al administrador.');
      },
    });
  }

  limpiarRechazadas() {
    this.offline.limpiarRechazadas();
    this.actualizarContadores();
  }

  get rechazadasDetalle() {
    return this.offline.rechazadas.slice(0, 5);
  }

  private iniciarSincronizacion() {
    this.detenerSincronizacion();
    this.actualizarContadores();
    this.renovarPadron();
    this.sincronizar();
    this.timers.push(setInterval(() => this.renovarPadron(), RENOVAR_PADRON_MS));
    this.timers.push(setInterval(() => this.sincronizar(), SINCRONIZAR_MS));
    window.addEventListener('online', this.alCambiarRed);
    window.addEventListener('offline', this.alCambiarRed);
  }

  private detenerSincronizacion() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    window.removeEventListener('online', this.alCambiarRed);
    window.removeEventListener('offline', this.alCambiarRed);
  }

  /** Sin internet: reconoce contra el padrón guardado en la tableta. */
  private reconocerSinConexion(descriptor: Float32Array) {
    const e = this.offline.reconocerLocal(descriptor);
    this.procesarReconocimiento(e ? this.offline.estadoLocal(e) : { reconocido: false });
  }

  // ── Activación del kiosco ────────────────────────────────
  /** Kiosco activado en esta tableta (null = falta activarlo). */
  sesionKiosco: SesionKiosco | null = null;
  verificandoKiosco = true;
  codigoIngresado = '';
  errorActivacion = '';
  activando = false;

  /** El superadmin suspendió el kiosco: se conserva el código y se puede reintentar. */
  suspendido = false;

  async ngOnInit() {
    const modelos = this.cargarModelosIA();
    this.verificarKiosco();
    await modelos;
  }

  /** Valida el código guardado en la tableta (al abrir o al reintentar tras una suspensión). */
  verificarKiosco() {
    if (!this.kiosco.codigo) {
      this.verificandoKiosco = false;
      return;
    }
    this.verificandoKiosco = true;
    this.kiosco.sesion().subscribe({
      next: (sesion) => {
        this.suspendido = false;
        this.alActivar(sesion);
      },
      error: (err) => {
        if (esSuspension(err)) {
          this.alSuspender();
        } else if (err?.status === 401) {
          this.alPerderAutorizacion('El código de este kiosco ya no es válido. Pide uno nuevo al administrador.');
        } else if (esFallaDeRed(err) && this.offline.sesion && this.offline.padron) {
          // Sin internet al arrancar: trabaja con lo guardado y sincroniza al volver
          this.suspendido = false;
          this.enLinea = false;
          this.alActivar(this.offline.sesion);
        } else {
          this.verificandoKiosco = false;
          this.errorActivacion = 'No se pudo conectar con el servidor.';
        }
      },
    });
  }

  /** Suspendido: detiene la cámara pero NO olvida el código. */
  private alSuspender() {
    this.detenerSincronizacion();
    this.suspendido = true;
    this.sesionKiosco = null;
    this.verificandoKiosco = false;
    this.resetearPantallaKiosco();
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
  }

  activar() {
    const codigo = this.codigoIngresado.trim();
    if (!codigo) return;
    this.activando = true;
    this.errorActivacion = '';
    this.kiosco.sesion(codigo).subscribe({
      next: (sesion) => {
        this.activando = false;
        this.kiosco.guardarCodigo(codigo);
        this.codigoIngresado = '';
        this.alActivar(sesion);
      },
      error: (err) => {
        this.activando = false;
        if (esSuspension(err)) {
          // Código válido pero kiosco suspendido: se guarda para cuando lo reactiven
          this.kiosco.guardarCodigo(codigo);
          this.codigoIngresado = '';
          this.alSuspender();
          return;
        }
        this.errorActivacion = err?.status === 401
          ? 'Código inválido. Revísalo o pide uno nuevo al administrador.'
          : err?.status === 429
            ? 'Demasiados intentos. Espera un minuto.'
            : 'No se pudo conectar con el servidor.';
      },
    });
  }

  private alActivar(sesion: SesionKiosco) {
    this.sesionKiosco = sesion;
    this.verificandoKiosco = false;
    this.offline.guardarSesion(sesion);
    this.iniciarCamara();
    this.iniciarSincronizacion();
  }

  /** El código dejó de ser válido (revocado o regenerado): vuelve a la pantalla de activación. */
  private alPerderAutorizacion(mensaje: string) {
    this.detenerSincronizacion();
    this.kiosco.olvidarCodigo();
    this.offline.olvidarTodo();
    this.sesionKiosco = null;
    this.verificandoKiosco = false;
    this.errorActivacion = mensaje;
    this.resetearPantallaKiosco();
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
  }

  async cargarModelosIA() {
    // Modelos locales: los mismos con los que se registran los rostros, para que
    // los descriptores sean comparables y no depender de un CDN externo.
    const rutaModelos = 'assets/models';
    try {
      await faceapi.nets.ssdMobilenetv1.loadFromUri(rutaModelos);
      await faceapi.nets.faceLandmark68Net.loadFromUri(rutaModelos);
      await faceapi.nets.faceRecognitionNet.loadFromUri(rutaModelos);
      this.iaInicializada = true;
      console.log("✅ IA Lista");
    } catch (e) {
      console.error("❌ Fallo IA:", e);
    }
  }

  async iniciarCamara() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: 640, height: 480 } 
      });
      
      const video = this.videoElement.nativeElement;
      video.srcObject = stream;
      this.mediaStream = stream;

      video.onloadedmetadata = () => {
        video.play().catch(e => console.error("Error al iniciar video:", e));
      };
    } catch (error) {
      console.error("❌ Error al acceder a la cámara:", error);
    }
  }

  /** Evita arrancar dos bucles de detección si el video se reproduce de nuevo (re-activación). */
  private bucleActivo = false;

 async onVideoPlay() {
    if (this.bucleActivo) return;
    this.bucleActivo = true;
    const video = this.videoElement.nativeElement;
    const canvas = this.canvasElement.nativeElement;
    const opciones = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
    
    // ⏳ Variables de control para el auto-reinicio por abandono
    let framesSinDeteccion = 0;
    const umbralFrames = 15; // ~3 segundos de tolerancia a 200ms por frame

    const procesarFrame = async () => {
      const videoEsValido = video && video.readyState === 4;
      
      if (!videoEsValido || !this.iaInicializada) {
        setTimeout(procesarFrame, 500);
        return;
      }

      const detection = await faceapi.detectSingleFace(video, opciones)
        .withFaceLandmarks()
        .withFaceDescriptor();

      const displaySize = { width: video.clientWidth, height: video.clientHeight };
      faceapi.matchDimensions(canvas, displaySize);
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);

      if (detection) {
        // ✨ Si hay un rostro presente, reiniciamos el contador de abandono
        framesSinDeteccion = 0;

        // Dibujamos el recuadro morado institucional de la IA
        const resizedDetections = faceapi.resizeResults(detection, displaySize);
        if (ctx) {
          ctx.strokeStyle = '#a78bfa';
          ctx.lineWidth = 3;
        }
        faceapi.draw.drawDetections(canvas, resizedDetections);

        // Si la pantalla ya está congelada con un empleado, no volvemos a llamar al servicio
        if (this.empleadoIdentificado) {
          setTimeout(procesarFrame, 200);
          return;
        }

        if (!this.buscando && Date.now() >= this.pausaHasta) {
          this.buscando = true;
          this.scoreConfianzaActual = detection.detection.score;

          if (!this.enLinea) {
            this.reconocerSinConexion(detection.descriptor);
            setTimeout(procesarFrame, 200);
            return;
          }

          this.kiosco.reconocer(Array.from(detection.descriptor)).subscribe({
            next: (respuesta) => {
              this.enLinea = true;
              this.procesarReconocimiento(respuesta);
            },
            error: (err) => {
              if (esFallaDeRed(err)) {
                // Se cayó el internet: este mismo rostro se reconoce en la tableta
                this.enLinea = false;
                this.reconocerSinConexion(detection.descriptor);
                return;
              }
              if (esSuspension(err)) {
                this.alSuspender();
                return;
              }
              if (err?.status === 401) {
                this.alPerderAutorizacion('El código de este kiosco ya no es válido. Pide uno nuevo al administrador.');
                return;
              }
              this.candidato = null;
              this.pausar(PAUSA_TRAS_FALLO_MS);
              this.buscando = false;
            }
          });
        }
      } else {
        // 📉 CASO CONTRARIO: No hay ningún rostro en la cámara
        if (this.empleadoIdentificado) {
          framesSinDeteccion++;
          
          // Si pasa el tiempo límite sin detectar a nadie, limpiamos el kiosco automáticamente
          if (framesSinDeteccion >= umbralFrames) {
            console.log("🔄 Kiosco abandonado. Aplicando auto-limpieza...");
            this.resetearPantallaKiosco();
            framesSinDeteccion = 0;
          }
        }
      }
      
      setTimeout(procesarFrame, 200);
    };
    procesarFrame();
  }
  /** Los cuatro botones del kiosco; el backend decide cuáles están habilitados. */
  readonly acciones: { tipo: TipoEvento; texto: string; icono: string; clase: string }[] = [
    { tipo: 'ENTRADA', texto: 'Entrada', icono: '🚪', clase: 'entrada' },
    { tipo: 'INICIO_ALMUERZO', texto: 'Salida a comer', icono: '🍔', clase: 'inicio-comida' },
    { tipo: 'FIN_ALMUERZO', texto: 'Regreso de comer', icono: '☕', clase: 'fin-comida' },
    { tipo: 'SALIDA', texto: 'Salida', icono: '🏠', clase: 'salida' },
  ];

  registrando = false;

  get hayBotonDisponible(): boolean {
    const botones = this.empleadoIdentificado?.botones;
    return !!botones && this.acciones.some((a) => botones[a.tipo]?.habilitado);
  }

  /** Aviso del calendario para hoy (reposición, turno especial, festivo…). */
  get etiquetaDiaHoy(): string | null {
    const e = this.empleadoIdentificado;
    if (!e) return null;
    switch (e.tipo_dia) {
      case 'REPOSICION': return '🔁 Hoy es tu día de reposición';
      case 'TURNO_ESPECIAL': return '🕒 Hoy tienes un turno especial';
      case 'DIA_EXTRA': return '⭐ Día extra (se paga aparte)';
      case 'INHABIL':
      case 'DESCANSO_OTORGADO':
      case 'DESCANSO_SEMANAL': return e.motivo_dia;
      default: return null;
    }
  }

  etiqueta(tipo: TipoEvento): string {
    return this.acciones.find((a) => a.tipo === tipo)?.texto ?? tipo;
  }

  // Envía el evento seleccionado; el backend vuelve a validar secuencia y horario
  registrarEvento(tipo: TipoEvento) {
    if (!this.empleadoIdentificado || this.registrando) return;
    if (!this.empleadoIdentificado.botones?.[tipo]?.habilitado) return;
    this.registrando = true;

    // Con internet, fecha y hora las fija el servidor; el id evita duplicados si se reenvía
    const asistenciaPayload = {
      empleado_id: this.empleadoIdentificado.id,
      tipo_evento: tipo,
      score_confianza_ia: parseFloat(this.scoreConfianzaActual.toFixed(2)),
      id_cliente: nuevoIdCliente(),
    };

    if (!this.enLinea) {
      this.guardarSinConexion(asistenciaPayload, this.empleadoIdentificado.nombre);
      return;
    }

    this.kiosco.registrar(asistenciaPayload).subscribe({
      next: () => {
        this.registrando = false;
        this.mostrarToast(`¡${this.etiqueta(tipo)} registrada con éxito! 🎉`, 'success');
        this.resetearPantallaKiosco(PAUSA_TRAS_REGISTRO_MS);
      },
      error: (err) => {
        if (esFallaDeRed(err) && this.empleadoIdentificado) {
          // No hubo respuesta: se guarda con el mismo id; si sí llegó, el servidor no la duplica
          this.enLinea = false;
          this.guardarSinConexion(asistenciaPayload, this.empleadoIdentificado.nombre);
          return;
        }
        this.registrando = false;
        if (esSuspension(err)) {
          this.alSuspender();
          return;
        }
        if (err?.status === 401) {
          this.alPerderAutorizacion('El código de este kiosco ya no es válido. Pide uno nuevo al administrador.');
          return;
        }
        console.error(err);
        const mensaje = err?.error?.message;
        this.mostrarToast(
          typeof mensaje === 'string' ? mensaje : 'Error al registrar la asistencia en el servidor',
          'danger'
        );
        this.resetearPantallaKiosco(PAUSA_TRAS_REGISTRO_MS);
      }
    });
  }

  /** Guarda la checada en la tableta (hora de la tableta) para enviarla al reconectar. */
  private guardarSinConexion(
    p: { empleado_id: string; tipo_evento: TipoEvento; score_confianza_ia: number; id_cliente: string },
    nombre: string,
  ) {
    const { fecha, hora } = ahoraTableta();
    this.offline.encolar({ ...p, nombre, fecha, hora });
    this.actualizarContadores();
    this.registrando = false;
    this.mostrarToast(`${this.etiqueta(p.tipo_evento)} guardada sin conexión (${hora.slice(0, 5)}). Se enviará al volver el internet.`, 'warning');
    this.resetearPantallaKiosco(PAUSA_TRAS_REGISTRO_MS);
  }

  // Limpia el panel de información y reactiva la cámara del Kiosco
  private resetearPantallaKiosco(pausaMs = 0) {
    this.empleadoIdentificado = null;
    this.candidato = null;
    this.buscando = false;
    this.scoreConfianzaActual = 0;
    if (pausaMs) this.pausar(pausaMs);
  }

  async mostrarToast(mensaje: string, color: string) {
    const toast = await this.toastCtrl.create({
      message: mensaje,
      duration: 3000,
      position: 'bottom',
      color: color
    });
    await toast.present();
  }

  ngOnDestroy() {
    this.detenerSincronizacion();
    this.detenerCamara();
    if (this.timerResetUI) clearTimeout(this.timerResetUI);
  }

  detenerCamara() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
    }
  }
}