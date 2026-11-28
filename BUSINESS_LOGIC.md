# ERP - Business Logic

> It describes what the code implements.

## Problema de Negocio

Una red de sucursales de imagenologia dental enfrenta fuga de informacion comercial (recepcion accede a datos de doctores remitentes), falta de seguimiento de la cartera de doctores, corte de caja manual y facturacion desconectada de la operacion.

## Solucion

Sistema SaaS multi-tenant que aisla datos por rol, calcula automaticamente metricas de fidelizacion de doctores, automatiza corte de caja diario e integra facturacion CFDI 4.0 con FINKOK.

## Usuario Objetivo

| Rol | Descripcion | Acceso |
|-----|-------------|--------|
| Direccion | Gerencia con visibilidad total | Todo el sistema |
| Asesor Comercial | Seguimiento de cartera de doctores | Solo su cartera asignada |
| Recepcion | Registro de pacientes y ordenes | Solo su sucursal, sin datos comerciales |

## Arquitectura de Datos

**Input:** Registro de pacientes con doctor referente obligatorio, gastos de caja chica, metas mensuales, certificados CSD.

**Output:** Metricas automaticas de fidelizacion (Platino/Oro/Plata/Bronce/Inactivo), tendencias, alertas de riesgo, corte de caja diario, reporte anual vs metas, facturas CFDI 4.0 timbradas.

**Storage:** Supabase (PostgreSQL + Auth + RLS). Multi-tenant con tenant_id. Vista materializada view_doctores_metricas para metricas calculadas.

## Modelo de Negocio

SaaS por tenant. Cada tenant (empresa) puede tener multiples sucursales.

## Funcionalidades Principales

1. **Recepcion:** Registro de pacientes con doctor obligatorio, emision de tickets, control de ordenes del dia
2. **CRM Doctores:** 1,500 registros con fidelizacion automatica, tendencia, estatus, filtros combinados, asignacion masiva de cartera, alertas de riesgo, exportacion Excel
3. **Finanzas:** Corte de caja diario con desglose por metodo de pago, caja chica por sucursal, reporte anual ingresos vs metas, cuentas por cobrar
4. **Dashboards:** Tres vistas Bento Grid segun rol (Direccion, Asesor, Recepcion)
5. **Facturacion CFDI 4.0:** Generacion desde ordenes, timbrado con FINKOK, gestion de CSD, cancelacion
6. **Admin:** CRUD sucursales y usuarios con roles

## Stack Tecnologico

Next.js 16 + React 19 + TypeScript + Tailwind CSS 3.4 + Supabase + Zod + Zustand + xmlbuilder2 + soap (FINKOK) + xlsx (SheetJS) + Decimal.js

## Usuarios y Roles

- **Direccion:** Visibilidad total, modificacion total, asignacion de cartera, gestion de CSD, cancelacion de facturas
- **Asesor:** Solo su cartera de doctores, dashboard personal, alertas de riesgo de su cartera
- **Recepcion:** Registro de pacientes/ordenes, emision de tickets, gastos caja chica, emision de facturas (sin cancelar)
