// Maps world-tracked head motion into the bedroom and supplies a pinch-driven
// walk and sit sequence for people using the demo from a fixed spot.
const ENTRY = new vec3(-126, 99, 96)
const BEDSIDE = new vec3(-125, 99, 4)
const SEAT = new vec3(-86, 53, 4)
const HUD_PITCH = 12 * Math.PI / 180
const ROOM_HEADING = quat.fromEulerAngles(0, 29 * Math.PI / 180, 0)
const ROOM_WIDTH = 520
const BACK_WALL = -155
const FRONT_WALL = 196
const PREVIEW_WALL_MARGIN = 16
const MOUSE_LOOK_SPEED = 3.2
const MOUSE_PITCH_LIMIT = 65 * Math.PI / 180
const SEAT_EXIT_DISTANCE = 28
// Footprints include clearance for a first-person viewer walking past the furniture.
const FURNITURE = [
  {minX: -108, maxX: 46, minZ: -127, maxZ: 102}, // Bed and headboard
  {minX: 21, maxX: 75, minZ: -123, maxZ: -65}, // Nightstand
  {minX: 68, maxX: 192, minZ: -153, maxZ: -77}, // Computer desk
  {minX: 99, maxX: 161, minZ: -84, maxZ: -21}, // Desk chair
]

export type BedroomNavigation = {label: string; canWalkBack: boolean}

@component
export class FocusBedroom extends BaseScriptComponent {
  @input private camera!: Camera
  @input private room!: SceneObject
  @input private phone!: SceneObject
  @input private wall!: RenderMeshVisual
  @input private floor!: RenderMeshVisual
  @input private baseboard!: RenderMeshVisual

  public blocksMouseLookAt: ((point: vec2, camera: Camera) => boolean) | null = null

  private initialized = false
  private seated = false
  private lastPreviewEye: vec3 | null = null
  private lastCameraPosition: vec3 | null = null
  private roomYaw = ROOM_HEADING
  private roomRotation = ROOM_HEADING
  private lookYaw = 0
  private lookPitch = 0
  private lookDrag: {id: number; position: vec2; started: boolean} | null = null
  private transition: {route: vec3[]; startedAt: number; seconds: number; seated: boolean; navigation: BedroomNavigation} | null = null

  onAwake(): void {
    this.createEvent("LateUpdateEvent").bind(() => this.updateView())
    if (global.deviceInfoSystem.isEditor()) {
      this.createEvent("TouchStartEvent").bind((event) => {
        const point = event.getTouchPosition()
        // Leave the icon rail and the bottom navigation controls to UIKit.
        if (this.initialized && !this.lookDrag && point.x > 0.20 && point.y > 0.05 && point.y < 0.70 &&
            !this.blocksMouseLookAt?.(point, this.camera)) {
          this.lookDrag = {id: event.getTouchId(), position: point, started: false}
        }
      })
      this.createEvent("TouchMoveEvent").bind((event) => {
        if (this.lookDrag?.id === event.getTouchId()) this.dragLook(event.getTouchPosition())
      })
      this.createEvent("TouchEndEvent").bind((event) => {
        if (this.lookDrag?.id === event.getTouchId()) this.lookDrag = null
      })
    }
  }

  public initialize(): void {
    const model = this.wall.getSceneObject().getParent()
    this.encloseRoom(model)
    this.lightRoom()
    const cameraTransform = this.camera.getTransform()
    const roomTransform = this.room.getTransform()
    roomTransform.setWorldRotation(ROOM_HEADING)
    roomTransform.setWorldPosition(cameraTransform.getWorldPosition().sub(ROOM_HEADING.multiplyVec3(ENTRY)))
    this.phone.setParent(this.getSceneObject())
    this.phone.enabled = false
    this.initialized = true
    this.updateView()
  }

  public setPhoneVisible(visible: boolean): void {
    this.phone.enabled = visible
  }

  public isSeated(): boolean {
    return this.seated && !this.transition
  }

  public getRoomAnchor(): SceneObject {
    return this.room
  }

  private dragLook(position: vec2): void {
    const drag = this.lookDrag
    const delta = position.sub(drag.position)
    if (!drag.started && delta.length < 0.012) return
    drag.started = true
    drag.position = position
    this.lookYaw = (this.lookYaw + delta.x * MOUSE_LOOK_SPEED) % (2 * Math.PI)
    this.lookPitch = Math.max(-MOUSE_PITCH_LIMIT, Math.min(MOUSE_PITCH_LIMIT, this.lookPitch + delta.y * MOUSE_LOOK_SPEED))

    const eye = this.eyeInRoom()
    const camera = this.camera.getTransform()
    const horizRight = new vec3(camera.right.x, 0, camera.right.z).normalize()
    this.roomYaw = quat.fromEulerAngles(0, this.lookYaw, 0).multiply(ROOM_HEADING)
    this.roomRotation = quat.angleAxis(this.lookPitch, horizRight).multiply(this.roomYaw)
    const room = this.room.getTransform()
    room.setWorldRotation(this.roomRotation)
    room.setWorldPosition(camera.getWorldPosition().sub(this.roomRotation.multiplyVec3(eye)))
  }

  public readNavigation(): BedroomNavigation {
    if (this.transition) return this.transition.navigation
    if (this.seated) return {label: "Stand up", canWalkBack: false}
    const eye = this.eyeInRoom()
    const besideBed = eye.x >= -161 && eye.x <= -99 && eye.z >= -36 && eye.z <= 38
    return {label: besideBed ? "Sit on bed" : "Walk to bed", canWalkBack: besideBed}
  }

  public advance(): void {
    if (this.transition) return
    switch (this.readNavigation().label) {
      case "Walk to bed": this.walkToBed(); break
      case "Sit on bed": this.moveTo(SEAT, 0.65, true); break
      case "Stand up": this.moveTo(BEDSIDE, 0.65, false); break
    }
  }

  public walkBack(): void {
    if (!this.transition && this.readNavigation().canWalkBack) this.moveTo(ENTRY, 1.15, false)
  }

  private walkToBed(): void {
    const eye = this.eyeInRoom()
    if (eye.x < -110) {
      this.moveTo(BEDSIDE, 1.15, false)
    } else {
      // Route the guided walk through the aisle at the foot of the bed.
      this.moveTo(BEDSIDE, 2.9, false, [
        new vec3(eye.x, 99, 112),
        new vec3(BEDSIDE.x, 99, 112),
      ])
    }
  }

  private eyeInRoom(): vec3 {
    const roomOffset = this.camera.getTransform().getWorldPosition().sub(this.room.getTransform().getWorldPosition())
    return this.roomRotation.invert().multiplyVec3(roomOffset)
  }

  private moveTo(eye: vec3, seconds: number, seated: boolean, waypoints: vec3[] = []): void {
    const navigation = this.readNavigation()
    this.transition = {
      route: [this.eyeInRoom(), ...waypoints, eye],
      startedAt: getTime(),
      seconds,
      seated,
      navigation,
    }
  }

  private updateView(): void {
    if (!this.initialized) return
    const camera = this.camera.getTransform()
    const cameraPosition = camera.getWorldPosition()
    const hud = this.getSceneObject().getTransform()
    hud.setWorldPosition(cameraPosition)
    hud.setWorldRotation(camera.getWorldRotation().multiply(quat.fromEulerAngles(HUD_PITCH, 0, 0)))
    const previousCameraPosition = this.lastCameraPosition
    this.lastCameraPosition = cameraPosition

    if (!this.transition) {
      if (global.deviceInfoSystem.isEditor()) {
        if (previousCameraPosition && this.lookPitch !== 0) {
          // Lens Studio supplies native WASD motion. Undo the drag's pitch
          // contribution to translation so walking follows the floor.
          const movement = cameraPosition.sub(previousCameraPosition)
          const walking = this.roomRotation.multiplyVec3(this.roomYaw.invert().multiplyVec3(movement))
          const room = this.room.getTransform()
          room.setWorldPosition(room.getWorldPosition().add(movement.sub(walking)))
        }
        this.stayInsidePreviewRoom()
        if (this.seated && this.eyeInRoom().distance(SEAT) > SEAT_EXIT_DISTANCE) this.seated = false
      }
      return
    }
    const motion = this.transition
    const time = Math.min(1, (getTime() - motion.startedAt) / motion.seconds)
    const route = motion.route
    const progress = time * (route.length - 1)
    const segment = Math.min(route.length - 2, Math.floor(progress))
    const step = progress - segment
    const eased = step * step * (3 - 2 * step)
    const eye = vec3.lerp(route[segment], route[segment + 1], eased)
    this.room.getTransform().setWorldPosition(cameraPosition.sub(this.roomRotation.multiplyVec3(eye)))
    if (time === 1) {
      this.seated = motion.seated
      this.lastPreviewEye = null
      this.transition = null
    }
  }

  private stayInsidePreviewRoom(): void {
    const eye = this.eyeInRoom()
    const halfWidth = ROOM_WIDTH / 2 - PREVIEW_WALL_MARGIN
    let x = Math.max(-halfWidth, Math.min(halfWidth, eye.x))
    let z = Math.max(BACK_WALL + PREVIEW_WALL_MARGIN, Math.min(FRONT_WALL - PREVIEW_WALL_MARGIN, eye.z))
    const y = Math.max(-42, Math.min(215, eye.y))
    const previous = this.lastPreviewEye
    if (!this.seated && previous) {
      for (const object of FURNITURE) {
        if (previous.z > object.minZ && previous.z < object.maxZ) {
          x = this.stopAtEdge(previous.x, x, object.minX, object.maxX)
        }
      }
      for (const object of FURNITURE) {
        if (x > object.minX && x < object.maxX) {
          z = this.stopAtEdge(previous.z, z, object.minZ, object.maxZ)
        }
      }
    }
    this.lastPreviewEye = new vec3(x, y, z)
    if (Math.abs(eye.x - x) + Math.abs(eye.y - y) + Math.abs(eye.z - z) < 0.001) return
    const room = this.room.getTransform()
    room.setWorldPosition(room.getWorldPosition().add(this.roomRotation.multiplyVec3(eye.sub(this.lastPreviewEye))))
  }

  private stopAtEdge(from: number, to: number, min: number, max: number): number {
    if (from <= min + 0.001 && to > min) return min
    if (from >= max - 0.001 && to < max) return max
    return to
  }

  private encloseRoom(model: SceneObject): void {
    // The source meshes use meters within the scaled model.
    const depth = (FRONT_WALL - BACK_WALL) / 100
    const center = (FRONT_WALL + BACK_WALL) / 200
    const sideWidth = depth / (ROOM_WIDTH / 100)
    const frontOffset = (FRONT_WALL + BACK_WALL) / 100
    const floorDepth = depth / 2.75
    const floorTransform = this.floor.getTransform()
    floorTransform.setLocalScale(new vec3(1, 1, floorDepth))
    floorTransform.setLocalPosition(new vec3(0, 0, BACK_WALL / 100 * (1 - floorDepth)))

    const sides = [
      {name: "left", position: new vec3(-1.05, 0, center), angle: Math.PI / 2, scale: new vec3(sideWidth, 1, 1)},
      {name: "right", position: new vec3(1.05, 0, center), angle: -Math.PI / 2, scale: new vec3(sideWidth, 1, 1)},
      {name: "front", position: new vec3(0, 0, frontOffset), angle: Math.PI, scale: vec3.one()},
    ]
    for (const side of sides) {
      const rotation = new vec3(0, side.angle, 0)
      this.addSurface(model, this.wall, "Plaster " + side.name + " wall", side.position, rotation, side.scale)
      this.addSurface(model, this.baseboard, "Wood " + side.name + " baseboard", side.position, rotation, side.scale)
    }

    const ceilingDepth = depth / 2.96
    this.addSurface(model, this.wall, "Plaster ceiling", new vec3(0, 0.8, center - 0.87 * ceilingDepth),
      new vec3(Math.PI / 2, 0, 0), new vec3(1, ceilingDepth, 1))
  }

  private lightRoom(): void {
    const bounce = global.scene.createSceneObject("Soft bedroom ambient fill")
    bounce.setParent(this.room)
    bounce.layer = this.room.layer
    const fill = bounce.createComponent("Component.LightSource")
    fill.lightType = LightType.Ambient
    fill.color = new vec3(0.78, 0.84, 1)
    fill.intensity = 0.10

    const daylight = global.scene.createSceneObject("Dim window light")
    daylight.setParent(this.room)
    daylight.layer = this.room.layer
    daylight.getTransform().setLocalRotation(quat.fromEulerAngles(-0.75, -0.66, 0))
    const key = daylight.createComponent("Component.LightSource")
    key.lightType = LightType.Directional
    key.color = new vec3(0.82, 0.89, 1)
    key.intensity = 0.20

    const fixture = global.scene.createSceneObject("Bedside lamp glow")
    fixture.setParent(this.room)
    fixture.layer = this.room.layer
    fixture.getTransform().setLocalPosition(new vec3(52, 30, -94))
    const lamp = fixture.createComponent("Component.LightSource")
    lamp.lightType = LightType.Point
    lamp.color = new vec3(1, 0.75, 0.55)
    lamp.intensity = 0.30
    lamp.falloffType = FalloffType.Quadratic
    lamp.falloffRange = 135
  }

  private addSurface(
    model: SceneObject, source: RenderMeshVisual, name: string, position: vec3, rotation: vec3, scale: vec3
  ): void {
    const plane = global.scene.createSceneObject(name)
    plane.setParent(model)
    plane.layer = model.layer
    const transform = plane.getTransform()
    transform.setLocalPosition(position)
    transform.setLocalRotation(quat.fromEulerAngles(rotation.x, rotation.y, rotation.z))
    transform.setLocalScale(scale)
    const surface = plane.createComponent("Component.RenderMeshVisual")
    surface.mesh = source.mesh
    surface.mainMaterial = source.mainMaterial
    surface.setRenderOrder(source.getRenderOrder())
  }
}
