import handler from "../server/serverless";

export const config = {
  maxDuration: 60,
  api: {
    bodyParser: false,
  },
};

export default handler;
