import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import videoRouter from "./routes/video.routes.js";
import likeRouter from "./routes/like.routes.js";
import commentRouter from "./routes/comment.routes.js";
import subscriptionRouter from "./routes/subscription.routes.js"

const app = express();
app.use(cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    credentials: true,
}));

app.use(express.json({limit:"16kb"}));
app.use(express.urlencoded({extended:true,limit:"16kb"}));
app.use(express.static("public"));
app.use(cookieParser());

//routes importing 
import userRouter from "./routes/user.routes.js";

app.use("/api/v1/users",userRouter);
// so this basically creates a link something like http://localhost:8000/api/v1/users/registerUser ... cool isn't it?!

app.use("/api/v1/videos", videoRouter);

app.use("/api/v1/likes", likeRouter);


app.use("/api/v1/comments", commentRouter);

app.use("/api/v1/subscriptions", subscriptionRouter);

app.use((err, req, res, next) => {
    const status = err.status || 500;
    res.status(status).json({
        success: false,
        message: err.message || "Internal Server Error",
        errors: err.errors || [],
    });
})


export {app};