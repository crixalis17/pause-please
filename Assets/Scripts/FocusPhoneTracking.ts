// Runs the phone-only SnapML detector on the SPECS camera.
const INPUT_SIZE = 416;
const STRIDES = [8, 16, 32];
const PHONE_HEIGHT_CM = 15;
type TrackingMode = "off" | "camera";
type PhoneBox = { x: number; top: number; bottom: number; confidence: number };

@component
export class FocusPhoneTracking extends BaseScriptComponent {
    @input model!: MLAsset;
    @input viewCamera!: Camera;
    @input uiRoot!: SceneObject;
    @input reminderRoot!: SceneObject;
    @input virtualPhone!: SceneObject;
    @input bedroom!: SceneObject;

    private network: MLComponent;
    private stream: CameraModule.StreamingSession | null = null;
    private frameSubscription: EventRegistration | null = null;
    private latestFrame: CameraModule.Frame | null = null;
    private deviceCamera: DeviceCamera | null = null;
    private originalPosition: vec3;
    private originalRotation: quat;
    private reminderOffset: vec3;
    private mode: TrackingMode = "off";
    private nextInference = 0;
    private sourceWidth = 0;
    private sourceHeight = 0;
    private lastSeenAt = -Infinity;
    private lastTarget: vec3 | null = null;

    onAwake(): void {
        this.createEvent("UpdateEvent").bind(() => this.update());
        this.createEvent("OnDestroyEvent").bind(() => this.releaseSource());
    }

    public currentMode(): TrackingMode { return this.mode; }

    public start(): boolean {
        if (this.mode !== "off" || global.deviceInfoSystem.isEditor()) return false;
        if (!this.model || !this.viewCamera || !this.uiRoot || !this.reminderRoot) return false;
        this.originalPosition = this.uiRoot.getTransform().getWorldPosition();
        this.originalRotation = this.uiRoot.getTransform().getWorldRotation();
        this.reminderOffset = this.reminderRoot.getTransform().getLocalPosition();
        this.lastSeenAt = -Infinity;
        this.lastTarget = null;
        try {
            if (!this.network) this.buildDetector();
            if (!this.startCamera()) return false;
            this.mode = "camera";
            this.virtualPhone.enabled = false;
            this.bedroom.enabled = false;
            this.nextInference = 0;
            return true;
        } catch (error) {
            this.stop();
            print("Phone tracking could not start: " + error);
            return false;
        }
    }

    public stop(): void {
        this.mode = "off";
        this.releaseSource();
        this.virtualPhone.enabled = true;
        this.bedroom.enabled = true;
        const transform = this.uiRoot.getTransform();
        transform.setWorldRotation(this.originalRotation);
        transform.setWorldPosition(this.originalPosition);
    }

    private buildDetector(): void {
        this.network = this.getSceneObject().createComponent("Component.MLComponent");
        this.network.model = this.model;
        this.network.inferenceMode = MachineLearning.InferenceMode.Auto;
        const transformer = MachineLearning.createTransformerBuilder()
            .setStretch(false)
            .setHorizontalAlignment(HorizontalAlignment.Center)
            .setVerticalAlignment(VerticalAlignment.Center)
            .setFillColor(new vec4(114 / 255, 114 / 255, 114 / 255, 1))
            .build();
        const input = MachineLearning.createInputBuilder()
            .setName("images").setShape(new vec3(INPUT_SIZE, INPUT_SIZE, 3))
            .setTransformer(transformer).build();
        const outputs = STRIDES.map((stride) => {
            const cells = INPUT_SIZE / stride;
            return MachineLearning.createOutputBuilder().setName("phone_grid_" + stride)
                .setShape(new vec3(cells, cells, 6)).setOutputMode(MachineLearning.OutputMode.Data).build();
        });
        this.network.onRunningFinished = () => this.onInference();
        this.network.onLoadingFailed = (error) => this.modelFailed(error);
        this.network.onRunningFailed = (error) => this.modelFailed(error);
        this.network.build([input, ...outputs]);
    }

    private modelFailed(error: string): void {
        print("Phone detector failed: " + error);
        if (this.mode !== "off") this.stop();
        this.network.destroy();
        this.network = null;
    }

    private startCamera(): boolean {
        const module: CameraModule = require("LensStudio:CameraModule");
        const cameras = module.getCameras();
        const camera = cameras.find((candidate) => candidate.type === CameraModule.CameraType.Rgb &&
            candidate.facing === CameraModule.CameraFacing.World);
        const streams = camera?.getStreams().filter((option) => option.operation === CameraModule.Operation.Streaming &&
            option.imageFormat === CameraModule.ImageFormat.Yuv420 && option.width >= INPUT_SIZE);
        const stream = streams?.[streams.length - 1];
        if (!camera || !stream) {
            print("Phone tracking requires a world-facing SPECS colour camera.");
            return false;
        }
        const id = camera.location === CameraModule.CameraLocation.Left ?
            CameraModule.CameraId.Left_Color : CameraModule.CameraId.Right_Color;
        this.deviceCamera = global.deviceInfoSystem.getTrackingCameraForId(id);
        const session = module.createStreamingSession();
        const config = new CameraModule.StreamConfig();
        config.stream = stream;
        this.frameSubscription = session.onNewFrame.add((frame) => { this.latestFrame = frame; });
        const result = session.start(config);
        if (result !== CameraModule.Result.Success) {
            session.onNewFrame.remove(this.frameSubscription);
            this.frameSubscription = null;
            print("Phone camera stream could not start: " + result);
            return false;
        }
        this.stream = session;
        return true;
    }

    private releaseSource(): void {
        if (this.stream) {
            if (this.frameSubscription) this.stream.onNewFrame.remove(this.frameSubscription);
            this.stream.stop();
        }
        this.stream = null;
        this.frameSubscription = null;
        this.latestFrame = null;
    }

    private update(): void {
        if (this.mode === "off") return;
        const now = getTime();
        if (now < this.nextInference || this.network.state !== MachineLearning.ModelState.Idle) return;
        const texture = this.latestFrame?.texture;
        if (!texture) return;
        const width = texture.getWidth();
        const height = texture.getHeight();
        if (width < 16 || height < 16) return;
        this.sourceWidth = width;
        this.sourceHeight = height;
        this.nextInference = now + 0.125;
        this.network.getInput("images").texture = texture;
        this.network.runImmediate(false);
    }

    private onInference(): void {
        if (this.mode === "off") return;
        const box = this.readPhone();
        if (!box) return;
        if (this.lastSeenAt === -Infinity) print("Phone detected using " + this.mode + ", confidence " + box.confidence.toFixed(2));
        this.lastSeenAt = getTime();
        const cameraTransform = this.viewCamera.getTransform();
        const rotation = cameraTransform.getWorldRotation();
        const point = this.cameraAnchor(box);
        if (!point) return;
        this.lastTarget = this.lastTarget ? vec3.lerp(this.lastTarget, point, 0.5) : point;
        const transform = this.uiRoot.getTransform();
        transform.setWorldRotation(rotation);
        transform.setWorldPosition(this.lastTarget.sub(rotation.multiplyVec3(this.reminderOffset)));
    }

    private readPhone(): PhoneBox | null {
        const s = INPUT_SIZE / Math.max(this.sourceWidth, this.sourceHeight);
        const width = this.sourceWidth * s;
        const height = this.sourceHeight * s;
        const padX = (INPUT_SIZE - width) / 2;
        const padY = (INPUT_SIZE - height) / 2;
        let best: PhoneBox | null = null;
        for (const stride of STRIDES) {
            const grid = INPUT_SIZE / stride;
            const data = this.network.getOutput("phone_grid_" + stride).data;
            for (let row = 0; row < grid; row++) {
                for (let col = 0; col < grid; col++) {
                    const offset = (row * grid + col) * 6;
                    const confidence = data[offset + 4] * data[offset + 5];
                    if (!(confidence >= 0.55) || (best && confidence <= best.confidence)) continue;
                    const x = ((data[offset] + col) * stride - padX) / width;
                    const centerY = ((data[offset + 1] + row) * stride - padY) / height;
                    const halfHeight = Math.exp(data[offset + 3]) * stride / height / 2;
                    if (x < 0 || x > 1 || centerY < 0 || centerY > 1 || halfHeight < 0.035 || halfHeight > 0.65) continue;
                    best = { x, top: Math.max(0, centerY - halfHeight), bottom: Math.min(1, centerY + halfHeight), confidence };
                }
            }
        }
        return best;
    }

    private cameraAnchor(box: PhoneBox): vec3 | null {
        if (!this.deviceCamera) return null;
        const top = new vec2(box.x, box.top);
        const bottom = new vec2(box.x, box.bottom);
        const topAt60 = this.deviceCamera.unproject(top, 60);
        const bottomAt60 = this.deviceCamera.unproject(bottom, 60);
        const measured = Math.max(1, topAt60.distance(bottomAt60));
        const depth = Math.max(30, Math.min(140, 60 * PHONE_HEIGHT_CM / measured));
        const anchor = this.deviceCamera.unproject(new vec2(box.x, Math.max(0.06, box.top - 0.10)), depth);
        return this.viewCamera.getTransform().getWorldTransform().multiplyPoint(anchor);
    }
}
