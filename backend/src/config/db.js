// db.js — Centraliza la conexión a MongoDB para evitar repetir mongoose.connect en cada módulo
import mongoose from "mongoose";
import config from "./env.js";

/**
 * Estados posibles de la conexión de Mongoose mapeados por su código numérico.
 */
export const DB_CONNECTION_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

/**
 * Obtiene el estado actual de la conexión a la base de datos en formato legible.
 * @returns {string} Estado de la conexión ('disconnected', 'connected', 'connecting', 'disconnecting' o 'unknown')
 */
export const getDatabaseStatus = () => {
  const stateCode = mongoose.connection.readyState;
  return DB_CONNECTION_STATES[stateCode] || 'unknown';
};

let connectionPromise = null;

/**
 * Establece la conexión principal con MongoDB usando la URI configurada en el entorno.
 * Reutiliza la conexión activa o en curso en entornos serverless (Vercel) y evita cerrar el proceso.
 * @returns {Promise<import('mongoose').Mongoose|null>} Instancia de Mongoose o null si falla
 */
export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || config.mongoUri;
  if (process.env.VERCEL && (!process.env.MONGODB_URI && !process.env.MONGO_URI)) {
    console.warn('MONGODB_URI no está configurada en Vercel; omitiendo conexión a MongoDB local.');
    return null;
  }

  connectionPromise = mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000
  }).then((conn) => {
    console.log("MongoDB conectado correctamente");
    return conn;
  }).catch((error) => {
    console.error("Error al conectar a MongoDB:", error.message);
    if (config.nodeEnv !== "test" && !process.env.VERCEL) {
      process.exit(1);
    }
    return null;
  }).finally(() => {
    if (mongoose.connection.readyState !== 1) {
      connectionPromise = null;
    }
  });

  return connectionPromise;
};

/**
 * Cierra de forma controlada la conexión activa con MongoDB si se encuentra abierta.
 * @returns {Promise<void>}
 */
export const disconnectDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      console.log('[Database] Conexión a MongoDB cerrada');
    }
  } catch (error) {
    console.error(`[Database] Error cerrando conexión a MongoDB: ${error.message}`);
  }
};

/**
 * Agrupación de utilidades y estados de conexión a la base de datos.
 */
export const db = {
  getDatabaseStatus,
  connectDB,
  disconnectDB,
  DB_CONNECTION_STATES
};

// Listeners de ciclo de vida de la conexión para monitoreo en consola
mongoose.connection.on('disconnected', () => {
  console.warn('[Database] Desconectado de MongoDB');
});

mongoose.connection.on('reconnected', () => {
  console.log('[Database] Reconectado a MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.error(`[Database] Evento de error en MongoDB: ${err.message}`);
});

export default connectDB;
