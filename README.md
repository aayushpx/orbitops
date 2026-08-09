# OrbitOps

OrbitOps is a compact mission-operations simulator with telemetry, event injection, risk-based automation, and a human approval gate for high-risk actions.

## Demo

[<video controls width="100%" src="demo.mp4"></video>](https://github.com/user-attachments/assets/23ba9332-00bb-4fde-98c0-9bf19defc092)

## Run

```bash
npm install
npm start
```

Open the local URL shown in the terminal.

## Notes

- low-risk actions can execute automatically
- high-risk actions stay blocked until explicitly approved
- audit history records proposals, approvals, rejections, and results
