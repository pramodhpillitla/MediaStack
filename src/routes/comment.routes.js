import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { addComment, deleteComment, getVideoComments} from "../controllers/comment.controller.js";

const router = Router();

//get comments for a video
router.get("/:videoId", getVideoComments);

//add comment
router.post("/:videoId",verifyJWT, addComment);

//delete comment
router.delete("/:commentId",verifyJWT, deleteComment);

export default router;