# Graph Report - ana-rh-front  (2026-09-06)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 588 nodes · 1029 edges · 29 communities (20 shown, 6 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 44 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `edc3ebca`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- EmpleadosService
- VerNominaModalComponent
- @angular/core
- EditarEmpleadoSuperadminComponent
- options
- package.json
- AgregarEmpleadoSuperadminComponent
- AuthService
- devDependencies
- app
- dependencies
- AddEmpleadoModalComponent
- RegistrarIncidenciaModalComponent
- AsistenciasPage
- EditarEmpresaComponent
- main.ts
- AgregarEmpresaComponent
- scripts
- SaludoEmpleadoComponent
- HomePage
- VerIncidenciaModalComponent
- HomeAdminPage
- .eslintrc.json
- capacitor.config.ts
- zone.js
- environment.prod.ts

## God Nodes (most connected - your core abstractions)
1. `@angular/core` - 38 edges
2. `@angular/common` - 26 edges
3. `EmpleadosService` - 23 edges
4. `@angular/forms` - 23 edges
5. `ionicons` - 23 edges
6. `AuthService` - 21 edges
7. `EditarEmpleadoSuperadminComponent` - 20 edges
8. `AddEmpleadoModalComponent` - 19 edges
9. `Empresas` - 19 edges
10. `AgregarEmpleadoSuperadminComponent` - 19 edges

## Surprising Connections (you probably didn't know these)
- `EditarEmpleadoSuperadminComponent` --references--> `Sucursal`  [EXTRACTED]
  src/app/components/modals/editar-empleado-superadmin/editar-empleado-superadmin.component.ts → src/app/services/sucursales.ts
- `AgregarEmpleadoSuperadminComponent` --references--> `Empresa`  [EXTRACTED]
  src/app/components/modals/agregar-empleado-superadmin/agregar-empleado-superadmin.component.ts → src/app/services/empresas.ts
- `EditarEmpleadoSupervisorComponent` --references--> `Empleado`  [EXTRACTED]
  src/app/components/modals/editar-empleado-supervisor/editar-empleado-supervisor.component.ts → src/app/services/empleados.ts
- `ReconocimientoFacialPage` --references--> `EmpleadoIdentificado`  [EXTRACTED]
  src/app/reconocimiento-facial/reconocimiento-facial.page.ts → src/app/models1/empleado.interface.ts
- `EmpleadosPage` --references--> `Empleado`  [EXTRACTED]
  src/app/pages/admin/empleados/empleados.page.ts → src/app/services/empleados.ts

## Import Cycles
- None detected.

## Communities (29 total, 6 thin omitted)

### Community 0 - "EmpleadosService"
Cohesion: 0.05
Nodes (15): EditarEmpleadoSupervisorComponent, Component, Input, ViewChild, EmpleadoIdentificado, EmpleadosPage, Component, EmpleadosSupervisorPage (+7 more)

### Community 1 - "VerNominaModalComponent"
Cohesion: 0.05
Nodes (22): jspdf, jspdf-autotable, RegistrarNominaModalComponent, Component, Component, Input, VerNominaModalComponent, EmpleadoDetalleNomina (+14 more)

### Community 2 - "@angular/core"
Cohesion: 0.13
Nodes (16): @angular/common, @angular/core, @angular/forms, @angular/router, face-api.js, @ionic/angular, ionicons, rxjs (+8 more)

### Community 3 - "EditarEmpleadoSuperadminComponent"
Cohesion: 0.05
Nodes (14): AgregarSucursalComponent, Component, EditarEmpleadoSuperadminComponent, Component, Input, ViewChild, EditarSucursalComponent, Component (+6 more)

### Community 4 - "options"
Cohesion: 0.05
Nodes (49): architect, build, extract-i18n, lint, serve, test, builder, configurations (+41 more)

### Community 5 - "package.json"
Cohesion: 0.05
Nodes (41): author, description, homepage, name, private, version, @angular/animations, @angular/cli (+33 more)

### Community 6 - "AgregarEmpleadoSuperadminComponent"
Cohesion: 0.08
Nodes (8): AgregarEmpleadoSuperadminComponent, Component, ViewChild, SucursalesPage, Component, Sucursal, SucursalesService, Injectable

### Community 7 - "AuthService"
Cohesion: 0.08
Nodes (9): HostListener, HomeSupervisorPage, Component, DashboardPage, Component, LoginPage, Component, AuthService (+1 more)

### Community 8 - "devDependencies"
Cohesion: 0.07
Nodes (27): devDependencies, @angular/cli, @angular/compiler-cli, @angular-devkit/build-angular, @angular-eslint/builder, @angular-eslint/eslint-plugin, @angular-eslint/eslint-plugin-template, @angular-eslint/schematics (+19 more)

### Community 9 - "app"
Cohesion: 0.09
Nodes (22): setParserOptionsProject, setParserOptionsProject, prefix, projectType, root, schematics, sourceRoot, cli (+14 more)

### Community 10 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, @angular/animations, @angular/common, @angular/compiler, @angular/core, @angular/forms, @angular/platform-browser, @angular/platform-browser-dynamic (+15 more)

### Community 11 - "AddEmpleadoModalComponent"
Cohesion: 0.15
Nodes (3): AddEmpleadoModalComponent, Component, ViewChild

### Community 12 - "RegistrarIncidenciaModalComponent"
Cohesion: 0.15
Nodes (5): RegistrarIncidenciaModalComponent, Component, Input, IncidenciasService, Injectable

### Community 13 - "AsistenciasPage"
Cohesion: 0.19
Nodes (4): AsistenciasPage, Component, AsistenciasService, Injectable

### Community 14 - "EditarEmpresaComponent"
Cohesion: 0.22
Nodes (3): EditarEmpresaComponent, Component, Input

### Community 15 - "main.ts"
Cohesion: 0.32
Nodes (4): @angular/platform-browser, AppComponent, Component, routes

### Community 17 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, lint, ng, start, test, watch

### Community 18 - "SaludoEmpleadoComponent"
Cohesion: 0.33
Nodes (3): SaludoEmpleadoComponent, Component, Input

### Community 20 - "VerIncidenciaModalComponent"
Cohesion: 0.40
Nodes (3): Component, Input, VerIncidenciaModalComponent

### Community 22 - ".eslintrc.json"
Cohesion: 0.50
Nodes (3): ignorePatterns, overrides, root

## Knowledge Gaps
- **144 isolated node(s):** `EmpleadoDetalleNomina`, `EmpresaResponse`, `BORRADOR`, `PAGADA`, `TIMBRADA` (+139 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 278 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@angular/core` connect `@angular/core` to `EmpleadosService`, `VerNominaModalComponent`, `package.json`, `main.ts`, `SaludoEmpleadoComponent`?**
  _High betweenness centrality (0.186) - this node is a cross-community bridge._
- **Why does `@angular/common` connect `@angular/core` to `EmpleadosService`, `package.json`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Why does `@angular/forms` connect `@angular/core` to `EmpleadosService`, `package.json`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **What connects `EmpleadoDetalleNomina`, `EmpresaResponse`, `BORRADOR` to the rest of the system?**
  _144 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `EmpleadosService` be split into smaller, more focused modules?**
  _Cohesion score 0.05144230769230769 - nodes in this community are weakly interconnected._
- **Should `VerNominaModalComponent` be split into smaller, more focused modules?**
  _Cohesion score 0.05263157894736842 - nodes in this community are weakly interconnected._
- **Should `@angular/core` be split into smaller, more focused modules?**
  _Cohesion score 0.12844611528822056 - nodes in this community are weakly interconnected._