import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractorInputType, TargetingMode} from "InteractionKit.lspkg/Core/Interactor/Interactor"

const PAGE_THRESHOLD = 0.20
const WHEEL_BURST_GAP = 0.30
const REEL_VOLUME = 0.65
const COVER = requireAsset("../Scenery/Feed/Cover.jpg") as Texture
const REELS = [
    {video: requireAsset("../Scenery/Feed/Reel 01.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 01.mp3") as AudioTrackAsset},
    {video: requireAsset("../Scenery/Feed/Reel 02.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 02.mp3") as AudioTrackAsset},
    {video: requireAsset("../Scenery/Feed/Reel 03.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 03.mp3") as AudioTrackAsset},
    {video: requireAsset("../Scenery/Feed/Reel 04.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 04.mp3") as AudioTrackAsset},
    {video: requireAsset("../Scenery/Feed/Reel 05.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 05.mp3") as AudioTrackAsset},
    {video: requireAsset("../Scenery/Feed/Reel 06.mp4") as Texture, sound: requireAsset("../Scenery/Feed/Reel 06.mp3") as AudioTrackAsset},
]

@component
export class FocusPhoneScreen extends BaseScriptComponent {
    @input screen!: RenderMeshVisual
    @input camera!: Camera

    public onScrollInput: (() => boolean) | null = null
    public onScrollInterrupted: (() => void) | null = null

    private material: Material
    private audio: AudioComponent
    private player: VideoTextureProvider | null = null
    private boundVideo: Texture | null = null
    private playbackEnabled = false
    private inputEnabled = false
    private page = 0
    private swipeDistance = 0
    private pageChanged = false
    private lastWheelAt = -Infinity
    private screenTarget: Interactable
    private touch: {id: number; point: vec2} | null = null
    private min: vec3
    private max: vec3

    onAwake(): void {
        this.createEvent("OnStartEvent").bind(() => this.setupScreen())
        this.createEvent("UpdateEvent").bind(() => this.updatePlayback())
        this.createEvent("OnDestroyEvent").bind(() => this.unloadReel())
        if (global.deviceInfoSystem.isEditor()) {
            this.createEvent("TouchStartEvent").bind((event) => {
                const point = event.getTouchPosition()
                if (!this.touch && this.capturesDesktopDrag(point)) {
                    this.startSwipe()
                    this.touch = {id: event.getTouchId(), point}
                }
            })
            this.createEvent("TouchMoveEvent").bind((event) => {
                if (this.touch?.id !== event.getTouchId()) return
                const point = event.getTouchPosition()
                const delta = this.touch.point.y - point.y
                if (Math.abs(delta) >= 0.001) {
                    this.touch.point = point
                    this.scroll(delta / this.projectedHeight())
                }
            })
            this.createEvent("TouchEndEvent").bind((event) => {
                if (this.touch?.id !== event.getTouchId()) return
                this.touch = null
            })
        }
    }

    public setInputEnabled(enabled: boolean): void {
        if (this.inputEnabled === enabled) return
        this.inputEnabled = enabled
        if (this.screenTarget) this.screenTarget.enabled = enabled
        if (!enabled) {
            this.touch = null
            this.startSwipe()
            this.onScrollInterrupted?.()
        }
    }

    public readPosition(): number {
        return this.page
    }

    public setPlaybackEnabled(enabled: boolean): void {
        if (this.playbackEnabled === enabled) return
        this.playbackEnabled = enabled
        if (!enabled) {
            if (this.player?.status === VideoStatus.Playing) this.player.pause()
            if (this.audio?.isPlaying()) this.audio.pause()
        }
    }

    public playback(): { clip: string; time: number; playing: boolean; sound: string; soundPlaying: boolean } {
        const clip = this.currentReel().video
        return {
            clip: clip.name,
            time: this.player?.lastFrameTime ?? 0,
            playing: this.boundVideo === clip && this.player?.status === VideoStatus.Playing,
            sound: this.audio?.audioTrack?.name ?? "",
            soundPlaying: this.audio?.isPlaying() ?? false,
        }
    }

    public capturesDesktopDrag(point: vec2): boolean {
        return this.inputEnabled && !!this.screenTarget && this.screen.isEnabledInHierarchy && this.hitScreen(point)
    }

    private setupScreen(): void {
        this.min = this.screen.localAabbMin()
        this.max = this.screen.localAabbMax()
        this.audio = this.getSceneObject().createComponent("Component.AudioComponent")
        this.audio.volume = REEL_VOLUME
        this.audio.mixToSnap = true
        this.audio.playbackMode = Audio.PlaybackMode.LowPower
        this.material = this.screen.mainMaterial.clone()
        this.material.mainPass.baseColorTexture = COVER
        this.screen.mainMaterial = this.material

        const screenObject = this.screen.getSceneObject()
        const collider = screenObject.createComponent("Component.ColliderComponent")
        const shape = Shape.createBoxShape()
        shape.size = new vec3(this.max.x - this.min.x, this.max.y - this.min.y, 0.018)
        collider.shape = shape

        this.screenTarget = screenObject.createComponent(Interactable.getTypeName()) as Interactable
        this.screenTarget.colliders = [collider]
        this.screenTarget.targetingMode = TargetingMode.Direct | TargetingMode.Indirect
        this.screenTarget.enableInstantDrag = true
        this.screenTarget.enabled = this.inputEnabled
        this.screenTarget.onDragStart.add((event) => {
            if (event.interactor.inputType !== InteractorInputType.Mouse) this.startSwipe()
        })
        this.screenTarget.onDragUpdate.add((event) => {
            if (event.interactor.inputType === InteractorInputType.Mouse) return
            const transform = this.screen.getTransform()
            const height = (this.max.y - this.min.y) * transform.getWorldScale().y
            this.scroll(event.dragVector.dot(transform.up) / height)
        })

        if (global.deviceInfoSystem.isEditor()) {
            const scroll = screenObject.createComponent("Component.InteractionComponent")
            scroll.setCamera(this.camera)
            scroll.addMeshVisual(this.screen)
            scroll.onScroll.add((event) => {
                if (this.touch || !event.delta.y || !this.capturesDesktopDrag(event.position)) return
                const now = getTime()
                if (now - this.lastWheelAt > WHEEL_BURST_GAP) this.startSwipe()
                this.lastWheelAt = now
                this.scroll(-Math.sign(event.delta.y) * PAGE_THRESHOLD)
            })
        }
    }

    private startSwipe(): void {
        this.swipeDistance = 0
        this.pageChanged = false
    }

    private scroll(delta: number): void {
        if (!this.inputEnabled || !Number.isFinite(delta) || Math.abs(delta) < 0.0005) return
        if (this.page === 0 && !this.pageChanged && delta < 0 && this.swipeDistance <= 0) return
        if (!this.onScrollInput?.() || this.pageChanged) return
        this.swipeDistance += delta
        if (Math.abs(this.swipeDistance) < PAGE_THRESHOLD) return
        this.page += Math.sign(this.swipeDistance)
        this.pageChanged = true
        this.unloadReel()
    }

    private currentReel(): (typeof REELS)[number] {
        return REELS[this.page % REELS.length]
    }

    private updatePlayback(): void {
        if (!this.playbackEnabled || !this.material) return
        const {video, sound} = this.currentReel()
        if (!this.player) {
            this.player = video.control as VideoTextureProvider
            this.player.volume = 0
        }
        switch (this.player.status) {
            case VideoStatus.Unloaded: this.player.load(true); break
            case VideoStatus.Stopped:
                this.player.play(-1)
                break
            case VideoStatus.Paused: this.player.resume(); break
            case VideoStatus.Playing:
                if (this.boundVideo !== video && this.player.lastFrameTime > 0) {
                    this.material.mainPass.baseColorTexture = video
                    this.boundVideo = video
                }
                if (this.boundVideo === video) this.playSoundtrack(sound)
                break
        }
    }

    private playSoundtrack(soundtrack: AudioTrackAsset): void {
        if (!this.audio.audioTrack?.isSame(soundtrack)) {
            this.audio.audioTrack = soundtrack
            this.audio.play(-1)
        } else if (this.audio.isPaused()) {
            this.audio.resume()
        }
    }

    private unloadReel(): void {
        if (this.audio && !isNull(this.audio)) {
            this.audio.stop(false)
            this.audio.audioTrack = null
        }
        if (!this.player) return
        if (this.boundVideo) {
            this.material.mainPass.baseColorTexture = COVER
            this.boundVideo = null
        }
        if (this.player.status !== VideoStatus.Unloaded) this.player.unload()
        this.player = null
    }

    private projectedCorners(): vec2[] {
        const m = this.screen.getTransform().getWorldTransform()
        const {x: left, y: bottom, z} = this.min
        const {x: right, y: top} = this.max
        return [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) =>
            this.camera.worldSpaceToScreenSpace(m.multiplyPoint(new vec3(x, y, z)))
        )
    }

    private projectedHeight(): number {
        const corners = this.projectedCorners()
        return Math.max(0.01, (corners[2].y + corners[3].y - corners[0].y - corners[1].y) / 2)
    }

    private hitScreen(point: vec2): boolean {
        const corners = this.projectedCorners()
        const signs = corners.map((start, index) => {
            const end = corners[(index + 1) % corners.length]
            return (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x)
        })
        return signs.every((value) => value >= 0) || signs.every((value) => value <= 0)
    }
}
