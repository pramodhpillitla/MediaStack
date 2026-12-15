import { asyncHandler } from "../utils/asyncHandler.js";
import {ApiError} from "../utils/ApiError.js";
import jwt from "jsonwebtoken";
import {User} from "../models/user.model.js";
import {Subscription} from "../models/subscription.model.js";
import {uploadOnCloudinary} from "../utils/cloudinary.js";
import {ApiResponse} from "../utils/ApiResponse.js";

const getCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
});


const generateAccessAndRefreshTokens= async(userId)=>{
    try {
        const user = await User.findById(userId);
        const accessToken = user.generateAccessToken();
        const refreshToken = user.generateRefreshToken();

        user.refreshToken = refreshToken;
        await user.save({validateBeforeSave:false});

        return {accessToken,refreshToken};
    } catch (error) {
        throw new ApiError(500,'ERROR IN GENERATING ACCESS AND REFRESH TOKENS');
    }
}

const registerUser= asyncHandler(async (req,res)=>{
    //recieve data from the user 
    const {fullName,email,username,password} = req.body;
    console.log("email:",email,"\nfullName :",fullName,"\nusername:",username);
    
    //check if any of the fields are empty 
    if([fullName,email,username,password].some((field)=>!field?.trim())){
        throw new ApiError(400,"All fields are required")
    }
    //check if the user is already existed
    const existedUser =await User.findOne(
        {$or :[{username},{email}]}
    )

    if(existedUser){
        throw new ApiError(409,"User with same username or email exists");
    }
    
    //handle the files that are uploaded : avatar and coverImage

    const avatarLocalPath = req.files?.avatar?.[0]?.path;
    // const coverImageLocalPath = req.files?.coverImage[0]?.path;
    let coverImageLocalPath;
    if (req.files && Array.isArray(req.files.coverImage) && req.files.coverImage.length > 0) {
        coverImageLocalPath = req.files.coverImage[0].path
    }

    if(!avatarLocalPath){
        throw new ApiError(400,"avatar is required");
    }

    
    const avatar = await uploadOnCloudinary(avatarLocalPath);
    const coverImage = await uploadOnCloudinary(coverImageLocalPath);
    if(!avatar){
        throw new ApiError(500,"ERROR IN UPLOADING THE AVATAR. PLEASE RE-UPLOAD");
    }

    //store the user in the databasse 

    const user = await User.create(
        {
            avatar:avatar.url,
            coverImage: coverImage?.url || "",
            fullName : fullName,
            email: email,
            username : username.toLowerCase(),
            password: password,
        }
    )

    // checking if the database is updated by getting the user from the db without password and refreshtokenz
    const createdUser = await User.findById(user._id).select("-password -refreshToken");

    if(!createdUser){
        throw new ApiError(500,"ERROR IN UPDATING THE USER TO THE DATABASE")
    }


    return res.status(201).json(
        new ApiResponse(200,createdUser,"user is successfully registered!")
    )
})


const loginUser = asyncHandler(async (req,res)=>{
    const {username,email,password} = req.body;
    if(!(username || email)){
        throw new ApiError(400,"username and email are required");
    }

    const user =await User.findOne({
        $or : [{username:username},{email:email}]
    })
    if(!user){
        throw new ApiError(404,"user doesn't exist");
    }

    const isPasswordValid =await user.isPasswordCorrect(password);
    if(!isPasswordValid) {
        throw new ApiError(404,"incorrect password for the given username . please check and re-enter your password");
    }

    const {accessToken,refreshToken} = await generateAccessAndRefreshTokens(user._id);
    const loggedInUser = await User.findById(user._id).select("-password -refreshToken");

    const options = getCookieOptions();

    res.status(200)
    .cookie("accessToken",accessToken,options).cookie("refreshToken",refreshToken,options).json(new ApiResponse(200,{user:loggedInUser,accessToken,refreshToken},"user logged in successfully"));



})

const logoutUser = asyncHandler(async (req,res)=>{
    await User.findByIdAndUpdate(
        req.user._id,
        {
            $set:{
                refreshToken : undefined
            }
        },{
            new : true,
        }
    )
    const options = getCookieOptions();

    res.status(200)
    .clearCookie("accessToken",options)
    .clearCookie("refreshToken",options)
    .json(new ApiResponse(200,{},"user logged out successfully"));

})

const refreshAccessToken = asyncHandler(async (req,res)=>{
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken;
    if(!incomingRefreshToken){
        throw new ApiError(401,"unauthorized request");
    }
    try {
        const decodedToken = jwt.verify(incomingRefreshToken,process.env.REFRESH_TOKEN_SECRET);
        const user = await User.findById(decodedToken?._id);
        if(!user || user.refreshToken !== incomingRefreshToken){
            throw new ApiError(401,"unauthorized request");
        }
        const options = getCookieOptions();
    
        const {accessToken,refreshToken: newRefreshToken}=await generateAccessAndRefreshTokens(user._id);
    
        res.status(200)
        .cookie("accessToken",accessToken,options)
        .cookie("refreshToken",newRefreshToken,options)
        .json(new ApiResponse(200,{
            accessToken,
            refreshToken:newRefreshToken,
        },"Access Token is refreshed successfully!!"));
    } catch (error) {
        throw new ApiError(500,"error in refreshing access token");
    }



})
const changeCurrentPassword = asyncHandler(async(req, res) => {
    const {oldPassword, newPassword} = req.body

    

    const user = await User.findById(req.user?._id)
    const isPasswordCorrect = await user.isPasswordCorrect(oldPassword)

    if (!isPasswordCorrect) {
        throw new ApiError(400, "Invalid old password")
    }

    user.password = newPassword
    await user.save({validateBeforeSave: false})

    return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully"))
})


const getCurrentUser = asyncHandler(async(req, res) => {
    return res
    .status(200)
    .json(new ApiResponse(
        200,
        req.user,
        "User fetched successfully"
    ))
})

const updateAccountDetails = asyncHandler(async(req, res) => {
    const {fullName, email} = req.body

    if (!fullName || !email) {
        throw new ApiError(400, "All fields are required")
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set: {
                fullName,
                email: email
            }
        },
        {new: true}
        
    ).select("-password")

    return res
    .status(200)
    .json(new ApiResponse(200, user, "Account details updated successfully"))
});

const updateUserAvatar = asyncHandler(async(req, res) => {
    const avatarLocalPath = req.file?.path

    if (!avatarLocalPath) {
        throw new ApiError(400, "Avatar file is missing")
    }

    //TODO: delete old image - assignment

    const avatar = await uploadOnCloudinary(avatarLocalPath)

    if (!avatar.url) {
        throw new ApiError(400, "Error while uploading on avatar")
        
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                avatar: avatar.url
            }
        },
        {new: true}
    ).select("-password")

    return res
    .status(200)
    .json(
        new ApiResponse(200, user, "Avatar image updated successfully")
    )
})

const updateUserCoverImage = asyncHandler(async(req, res) => {
    const coverImageLocalPath = req.file?.path

    if (!coverImageLocalPath) {
        throw new ApiError(400, "Cover image file is missing")
    }

    //TODO: delete old image - assignment


    const coverImage = await uploadOnCloudinary(coverImageLocalPath)

    if (!coverImage.url) {
        throw new ApiError(400, "Error while uploading on avatar")
        
    }

    const user = await User.findByIdAndUpdate(
        req.user?._id,
        {
            $set:{
                coverImage: coverImage.url
            }
        },
        {new: true}
    ).select("-password")

    return res
    .status(200)
    .json(
        new ApiResponse(200, user, "Cover image updated successfully")
    )
})

const getUserChannelProfile = asyncHandler(async (req, res) => {
    const { username } = req.params;

    if (!username?.trim()) {
        throw new ApiError(400, "Username is required");
    }

    const channel = await User.findOne({ username: username.toLowerCase() }).select(
        "-password -refreshToken"
    );

    if (!channel) {
        throw new ApiError(404, "Channel does not exist");
    }

    const [subscribersCount, channelsSubscribedToCount, existingSubscription] =
        await Promise.all([
            Subscription.countDocuments({ channel: channel._id }),
            Subscription.countDocuments({ subscriber: channel._id }),
            req.user
                ? Subscription.exists({
                      subscriber: req.user._id,
                      channel: channel._id,
                  })
                : Promise.resolve(null),
        ]);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                ...channel.toObject(),
                subscribersCount,
                channelsSubscribedToCount,
                isSubscribed: Boolean(existingSubscription),
            },
            "User channel fetched successfully"
        )
    );
});



export {
    registerUser, 
    loginUser,
    logoutUser,
    refreshAccessToken,
    changeCurrentPassword,
    updateUserCoverImage,
    updateUserAvatar,
    updateAccountDetails,
    getCurrentUser,
    getUserChannelProfile
};