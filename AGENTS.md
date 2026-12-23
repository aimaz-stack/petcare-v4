# Guía para agentes · PetCare

PetCare V4 usa Angular en `frontend/`, Laravel en `backend/` y PostgreSQL. Personal y Refugio son dos espacios de la misma aplicación, no dos implementaciones.

## Elige el punto de entrada

| Si necesitas… | Abre… |
| --- | --- |
| Localizar una función, su endpoint y su prueba | [Mapa del proyecto](docs/agentes/mapa-del-proyecto.md) |
| Cambiar una pantalla, ruta, formulario o traducción | [Frontend](docs/agentes/frontend.md) |
| Cambiar una API, un permiso o una migración | [Backend](docs/agentes/backend.md) |
| Arrancar el proyecto o trabajar con los datos de ejemplo | [Datos y entornos](docs/agentes/datos-y-entornos.md) |
| Elegir qué comprobar antes de entregar | [Pruebas](docs/agentes/pruebas.md) |

## Reglas de trabajo

- Consulta primero `git status --short` y conserva los cambios existentes. Limita la edición a lo que pide la tarea.
- Respeta las convenciones del código cercano. Si cambia un contrato JSON, revisa el controlador o recurso Laravel, los modelos TypeScript y las pruebas de ambos lados.
- Valida permisos y pertenencia a una cuenta, centro o animal en Laravel. Angular puede ocultar acciones, pero no concede acceso.
- No añadas un simulador ni persistencia alternativa en el navegador. Los ejemplos se cargan en PostgreSQL mediante su entorno Docker separado.
- No subas `backend/.env`, datos reales ni credenciales privadas. No reinicialices bases ni borres volúmenes como paso de verificación.
- Para arrancar la app, usa las instrucciones del [README](README.md). Si mueves archivos de referencia o cambias un flujo de trabajo, actualiza el enlace o la guía correspondiente.
