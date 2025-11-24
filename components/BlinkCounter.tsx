import type { CameraView as CameraViewType } from "expo-camera";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const BACKEND_URL = "http://192.168.15.18:8080/api/blink"; // ⚠️ ALTERAR PARA SEU IP
const BLINK_THRESHOLD = 0.8;

export default function BlinkCounter() {
  const [permission, requestPermission] = useCameraPermissions();
  const [blinkCount, setBlinkCount] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [currentEAR, setCurrentEAR] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const cameraRef = useRef<CameraViewType>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const blinkDetectedRef = useRef(false);

  // Captura e processa frames periodicamente
  useEffect(() => {
    if (!isActive) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      return;
    }

    // Processa a cada 300ms (aproximadamente 3 FPS)
    intervalRef.current = setInterval(async () => {
      await captureAndProcess();
    }, 200) as any;

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isActive]);

  const captureAndProcess = async () => {
    if (!cameraRef.current || isProcessing) return;

    try {
      setIsProcessing(true);

      // Captura foto da câmera
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.3,
        base64: true,
        skipProcessing: true,
        isImageMirror: false,
        shutterSound: false, // CORRETO ✅
      });

      if (!photo || !photo.base64) return;

      // Envia para o backend
      const response = await fetch(`${BACKEND_URL}/detect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          image: photo.base64,
          threshold: BLINK_THRESHOLD,
        }),
      });

      if (!response.ok) {
        throw new Error("Erro na resposta do servidor");
      }

      const data = await response.json();

      // Atualiza EAR
      setCurrentEAR(data.ear);

      // Detecta piscada
      if (data.ear < BLINK_THRESHOLD && !blinkDetectedRef.current) {
        blinkDetectedRef.current = true;
        setBlinkCount((prev) => prev + 1);
      } else if (data.ear >= BLINK_THRESHOLD) {
        blinkDetectedRef.current = false;
      }
    } catch (error) {
      console.error("Erro ao processar frame:", error);
      // Não mostra alert para não interromper o fluxo
    } finally {
      setIsProcessing(false);
    }
  };

  const resetCount = () => {
    setBlinkCount(0);
    blinkDetectedRef.current = false;
    setCurrentEAR(null);
  };

  const toggleDetection = () => {
    if (!isActive) {
      // Testa conexão antes de iniciar
      testConnection();
    }
    setIsActive(!isActive);
  };

  const testConnection = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/health`, {
        method: "GET",
      });
      if (!response.ok) {
        Alert.alert("Erro", "Não foi possível conectar ao servidor");
      }
    } catch (error) {
      Alert.alert(
        "Erro de Conexão",
        "Verifique se o backend está rodando e se o IP está correto"
      );
    }
  };

  if (!permission) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>Verificando permissões...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.text}>Precisamos de acesso à câmera</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Permitir Câmera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="front"
        ref={cameraRef}
        enableTorch={false}
      />

      <View style={styles.overlay}>
        <View style={styles.counterContainer}>
          <Text style={styles.counterLabel}>Piscadas</Text>
          <Text style={styles.counterValue}>{blinkCount}</Text>
          {currentEAR !== null && (
            <Text style={styles.earValue}>EAR: {currentEAR.toFixed(3)}</Text>
          )}
          {isProcessing && (
            <Text style={styles.processingText}>Processando...</Text>
          )}
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            style={[styles.button, isActive && styles.buttonActive]}
            onPress={toggleDetection}
          >
            <Text style={styles.buttonText}>
              {isActive ? "Pausar" : "Iniciar"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.buttonReset]}
            onPress={resetCount}
          >
            <Text style={styles.buttonText}>Resetar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  overlay: {
    flex: 1,
    justifyContent: "space-between",
    padding: 20,
    paddingTop: 60,
    width: "100%",
  },
  counterContainer: {
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    padding: 20,
    borderRadius: 15,
    alignItems: "center",
  },
  counterLabel: {
    fontSize: 18,
    color: "#fff",
    marginBottom: 5,
  },
  counterValue: {
    fontSize: 48,
    fontWeight: "bold",
    color: "#00ff00",
  },
  earValue: {
    fontSize: 14,
    color: "#ffff00",
    marginTop: 5,
  },
  processingText: {
    fontSize: 12,
    color: "#00ffff",
    marginTop: 5,
  },
  instructions: {
    backgroundColor: "rgba(255, 165, 0, 0.8)",
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
  },
  instructionText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "bold",
    textAlign: "center",
  },
  controls: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 40,
  },
  button: {
    backgroundColor: "rgba(100, 100, 100, 0.8)",
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 10,
    minWidth: 120,
    alignItems: "center",
  },
  buttonActive: {
    backgroundColor: "rgba(0, 255, 0, 0.3)",
    borderWidth: 2,
    borderColor: "#00ff00",
  },
  buttonReset: {
    backgroundColor: "rgba(255, 100, 100, 0.8)",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  text: {
    color: "#fff",
    fontSize: 18,
    textAlign: "center",
    marginBottom: 20,
  },
});
