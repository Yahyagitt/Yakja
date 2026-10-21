import mongoose from "mongoose";

async function connectDB(){
    // try{
    console.log("trying to connect to db....")
    await mongoose.connect(process.env.MONGOOSE_URI!)
    console.log("connected to DB")
    // }catch(err){
    //     console.log(err)
    // }
}


export {connectDB}
