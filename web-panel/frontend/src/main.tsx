/**
 * Punto de entrada del Panel Institucional.
 */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { ProveedorSesion } from './app/AuthContext';
import { RutaProtegida } from './app/RutaProtegida';
import Dashboard from './pages/Dashboard';
import Informes from './pages/Informes';
import Login from './pages/Login';
import Preparada from './pages/Preparada';
import RegistroAtencion from './pages/RegistroAtencion';
import Citas from './pages/Citas';
import Orientacion from './pages/Orientacion';
import ApoyoAcademico from './pages/ApoyoAcademico';
import './styles.css';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route
        element={
          <RutaProtegida>
            <AppShell />
          </RutaProtegida>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="atencion" element={<RegistroAtencion />} />
        <Route path="informes" element={<Informes />} />

        <Route path="orientacion" element={<Orientacion />} />
        <Route path="citas" element={<Citas />} />
        <Route path="apoyo" element={<ApoyoAcademico />} />
        <Route path="agenda" element={<Preparada ruta="/agenda" />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ProveedorSesion>
        <App />
      </ProveedorSesion>
    </BrowserRouter>
  </React.StrictMode>,
);
