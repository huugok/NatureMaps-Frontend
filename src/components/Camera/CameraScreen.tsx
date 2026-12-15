import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CameraMode, PermissionStatus, CameraScreenProps } from './types';
import { CameraPermissionPrompt } from './CameraPermissionPrompt';
import { CameraPermissionDenied } from './CameraPermissionDenied';
import { useApp } from '../../context/useApp';
import { CameraActive } from './CameraActive';
import { NatureMapsMark } from '../ui/NatureMapsMark';
import { isPermissionEnabled } from '../../services/permissionPreferences';

export const CameraScreen: React.FC<CameraScreenProps> = ({
  onClose,
  initialMode = 'planta',
  onPhotoCaptured,
  onIdentifyPhoto,
  onOpenSpecies,
  onSavePhotoToFicha,
  resetCaptureToken = 0,
  identificationStatus = 'idle',
  identificationResults = null,
  identificationError = null,
}) => {
  const { t } = useApp();
  const navigate = useNavigate();
  const [permission, setPermission] = useState<PermissionStatus>(() =>
    isPermissionEnabled('camera') ? 'checking' : 'denied',
  );
  const [mode, setMode] = useState<CameraMode>(initialMode);
  /**
   * Foto activa del escaneo. Vive aquí y no en `CameraActive` para que la
   * imagen elegida en la galería llegue a la vista previa aunque la cámara
   * todavía no esté montada (permiso pendiente o denegado).
   */
  const [photo, setPhoto] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  /**
   * Stream abierto al conceder el permiso. Se entrega a `CameraActive` en vez de
   * cerrarlo y abrir otro: muchos móviles fallan al reabrir la cámara enseguida.
   */
  const grantedStreamRef = useRef<MediaStream | null>(null);
  const requestingRef = useRef(false);
  const mountedRef = useRef(true);

  const takeGrantedStream = () => {
    const stream = grantedStreamRef.current;
    grantedStreamRef.current = null;
    return stream;
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      grantedStreamRef.current?.getTracks().forEach((track) => track.stop());
      grantedStreamRef.current = null;
    };
  }, []);

  useEffect(() => {
    setPhoto(null);
  }, [resetCaptureToken]);

  // Comprobar si el navegador ya concedió permisos previamente
  useEffect(() => {
    if (!isPermissionEnabled('camera')) return;
    let isMounted = true;

    async function checkExistingPermission() {
      if (navigator.permissions && navigator.permissions.query) {
        try {
          // Consultar el estado de permisos de la cámara si la API está disponible
          const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (!isMounted) return;

          if (status.state === 'granted') {
            setPermission('granted');
          } else if (status.state === 'denied') {
            setPermission('denied');
          } else {
            setPermission('prompt');
          }

          status.onchange = () => {
            // Mientras se pide el permiso, el estado lo decide esa petición.
            if (!isMounted || requestingRef.current) return;
            if (status.state === 'granted') setPermission('granted');
            else if (status.state === 'denied') setPermission('denied');
            else setPermission('prompt');
          };
        } catch {
          // Si permissions.query no soporta 'camera', mostramos el paso de permiso.
          if (isMounted) setPermission('prompt');
        }
      } else {
        setPermission('prompt');
      }
    }

    void checkExistingPermission();

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkExistingPermission();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Solicitar permiso de cámara
  const handleRequestPermission = async () => {
    if (!isPermissionEnabled('camera')) {
      setPermission('denied');
      return;
    }
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        if (requestingRef.current) return;
        requestingRef.current = true;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        grantedStreamRef.current = stream;
        setPermission('granted');
      } else {
        // En entornos sin mediaDevices, concedemos para mostrar el visor con simulación
        setPermission('granted');
      }
    } catch {
      // Usuario rechazó el permiso en el navegador o no hay cámara
      setPermission('denied');
    } finally {
      requestingRef.current = false;
    }
  };

  // El usuario pulsa "No permitir cámara"
  const handleDenyPermission = () => {
    setPermission('denied');
  };

  // Abrir selector de galería
  const handleOpenGallery = () => {
    fileInputRef.current?.click();
  };

  // Manejar imagen elegida de la galería
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        // La foto elegida entra directamente al flujo de identificación.
        setPhoto(dataUrl);
        setPermission('granted');
        onPhotoCaptured?.(dataUrl, mode);
        if (mode === 'planta') onIdentifyPhoto?.(dataUrl, mode);
      };
      reader.readAsDataURL(file);
    }
    // Reset para permitir seleccionar el mismo archivo
    e.target.value = '';
  };

  return (
    <div className="relative w-full h-full min-h-0 bg-night">
      {/* Input oculto para elegir foto de la galería */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        aria-hidden="true"
        className="hidden"
        onChange={handleFileChange}
      />

      {permission === 'checking' && (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-4 bg-catalog-night"
          role="status"
          aria-label={t('camera.checking')}
        >
          <div className="relative grid size-20 place-items-center rounded-[22px] bg-catalog-teal/15 ring-1 ring-catalog-line/25">
            <NatureMapsMark size={48} className="text-catalog-line animate-pulse" />
          </div>
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-catalog-teal/20">
            <span className="block h-full w-1/2 animate-pulse rounded-full bg-catalog-teal" />
          </span>
        </div>
      )}

      {/* Estado 1: Solicitud inicial de permiso de cámara */}
      {permission === 'prompt' && (
        <CameraPermissionPrompt
          onAllow={() => void handleRequestPermission()}
          onDeny={handleDenyPermission}
          onSelectFromGallery={handleOpenGallery}
          onBack={onClose}
        />
      )}

      {/* Estado 2: Permiso denegado / Cámara desactivada */}
      {permission === 'denied' && (
        <CameraPermissionDenied
          mode={mode}
          onModeChange={setMode}
          onOpenSettings={() => navigate('/ajustes/permisos')}
          onSelectFromGallery={handleOpenGallery}
          onBack={onClose}
        />
      )}

      {/* Estado 3: visor de cámara e identificación directa */}
      {permission === 'granted' && (
        <CameraActive
          mode={mode}
          onClose={onClose}
          onSelectFromGallery={handleOpenGallery}
          onPhotoCaptured={onPhotoCaptured}
          onIdentifyPhoto={onIdentifyPhoto}
          onOpenSpecies={onOpenSpecies}
          onSavePhotoToFicha={onSavePhotoToFicha}
          identificationStatus={identificationStatus}
          identificationResults={identificationResults}
          identificationError={identificationError}
          photo={photo}
          onPhotoChange={setPhoto}
          takeInitialStream={takeGrantedStream}
        />
      )}
    </div>
  );
};
