import mongoose from "mongoose";

const tagsSchema = new mongoose.Schema({
   title: {
      type:String,
      unique: true 
      //unique: true applies to the entire MongoDB collection, not just to one user's documents.
   },
   
})

const tagsModel = mongoose.model("tags", tagsSchema)
export default tagsModel

/*I want "javascript" to represent one tag, not have:

javascript
javascript
javascript
javascript

for different users. Tag system is acting like a shared vocabulary.*/