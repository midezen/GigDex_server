import express from "express";
import mongoose from "mongoose";
import "dotenv/config";
import cors from "cors";

const app = express();
const PORT = 5000 || process.env.PORT;

app.use(cors());
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("DB is successfully connected"))
  .catch((error) => console.log("db not connected"));

app.listen(PORT, () => {
  console.log("app is running on port" + PORT);
});
