from app.config import settings
from app.face_pipeline import face_pipeline


def main() -> None:
    model_path = settings.facenet_model
    print(f"Model path: {model_path}")

    if not model_path.exists():
        print("Status: MISSING")
        print(
            "Weka model ya FaceNet ONNX kwenye path hiyo kisha urudie script hii."
        )
        return

    try:
        session = face_pipeline.ensure_model()
        input_name = session.get_inputs()[0].name
        output_name = session.get_outputs()[0].name
        print("Status: READY")
        print(f"Input tensor: {input_name}")
        print(f"Output tensor: {output_name}")
    except Exception as error:  # noqa: BLE001
        print("Status: FAILED")
        print(f"Error: {error}")


if __name__ == "__main__":
    main()
