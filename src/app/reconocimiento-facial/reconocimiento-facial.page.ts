import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonTitle, IonToolbar, ToastController } from '@ionic/angular/standalone';
import { EmpleadosService } from '../services/empleados';
import { EmpleadoIdentificado, TipoEvento } from '../models1/empleado.interface';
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

  @ViewChild('videoElement', { static: true }) videoElement!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasElement', { static: true }) canvasElement!: ElementRef<HTMLCanvasElement>;

  constructor(
    private empleadosService: EmpleadosService,
    private toastCtrl: ToastController
  ) { }

  async ngOnInit() {
    await this.cargarModelosIA();
    await this.iniciarCamara();
  }

  async cargarModelosIA() {
    const rutaModelos = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights';
    try {
      await faceapi.nets.tinyFaceDetector.loadFromUri(rutaModelos);
      await faceapi.nets.faceLandmark68TinyNet.loadFromUri(rutaModelos);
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

 async onVideoPlay() {
    const video = this.videoElement.nativeElement;
    const canvas = this.canvasElement.nativeElement;
    const opciones = new faceapi.TinyFaceDetectorOptions({ inputSize: 224 });
    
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
        .withFaceLandmarks(true)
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

        if (!this.buscando) {
          this.buscando = true;
          this.scoreConfianzaActual = detection.detection.score;

          this.empleadosService.reconocer(Array.from(detection.descriptor)).subscribe({
            next: (empleado: EmpleadoIdentificado) => {
              this.empleadoIdentificado = empleado;
            },
            error: () => {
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

  etiqueta(tipo: TipoEvento): string {
    return this.acciones.find((a) => a.tipo === tipo)?.texto ?? tipo;
  }

  // Envía el evento seleccionado; el backend vuelve a validar secuencia y horario
  registrarEvento(tipo: TipoEvento) {
    if (!this.empleadoIdentificado || this.registrando) return;
    if (!this.empleadoIdentificado.botones?.[tipo]?.habilitado) return;
    this.registrando = true;

    // Fecha y hora las fija el servidor; el kiosco solo indica quién y qué evento
    const asistenciaPayload = {
      empleado_id: this.empleadoIdentificado.id,
      tipo_evento: tipo,
      score_confianza_ia: parseFloat(this.scoreConfianzaActual.toFixed(2))
    };

    this.empleadosService.guardarAsistencia(asistenciaPayload).subscribe({
      next: () => {
        this.registrando = false;
        this.mostrarToast(`¡${this.etiqueta(tipo)} registrada con éxito! 🎉`, 'success');
        this.resetearPantallaKiosco();
      },
      error: (err) => {
        this.registrando = false;
        console.error(err);
        const mensaje = err?.error?.message;
        this.mostrarToast(
          typeof mensaje === 'string' ? mensaje : 'Error al registrar la asistencia en el servidor',
          'danger'
        );
        this.resetearPantallaKiosco();
      }
    });
  }

  // Limpia el panel de información y reactiva la cámara del Kiosco
  private resetearPantallaKiosco() {
    this.empleadoIdentificado = null;
    this.buscando = false;
    this.scoreConfianzaActual = 0;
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
    this.detenerCamara();
    if (this.timerResetUI) clearTimeout(this.timerResetUI);
  }

  detenerCamara() {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
    }
  }
}