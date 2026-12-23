import serverlessModule from "../dist-serverless/index.cjs";

type ServerlessHandler = (req: unknown, res: unknown) => Promise<void> | void;

const resolved = serverlessModule as ServerlessHandler | { default?: ServerlessHandler };
const handler = typeof resolved === "function" ? resolved : resolved?.default;

if (typeof handler !== "function") {
  throw new Error(
    "Failed to resolve default serverless handler export from dist-serverless/index.cjs. Ensure `npm run build:serverless` completed before deployment."
  );
}

export const config = {
  maxDuration: 60,
  api: {
    bodyParser: false,
  },
};

export default handler;
