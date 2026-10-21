import tagsModel from "../models/tags.model.js"
import mongoose from "mongoose";

async function resolveTags(tags: string[], session?: mongoose.ClientSession) {

    //MongoDB's Node.js driver does not support parallel operations such as Promise.all() on the same session inside a transaction. So our transaction-aware resolveTags() should not use Promise.all() once it receives a session.
    //MongoDB's current Node.js driver documentation explicitly says: Avoid parallelism such as Promise.all() inside a transaction; parallel operations using one session are not supported.

    /*
    Outside transaction:
    Promise.all()
    → useful for independent operations

    Inside one transaction/session:
    sequential await
    → required safe pattern
    */

    /*
    findOneAndUpdate()

    FILTER
    { title: "react" }
       ↓
    Find "react"
       ↓
    FOUND ✅
       ↓
    upsert?
    "Do I need to insert?"
       ↓
    NO
       ↓
    $setOnInsert?
    "Only for insertion"
       ↓
    IGNORED
       ↓
    new: true
       ↓
    return existing document
       ↓
    { _id: AAA, title: "react" }
    */
    const tagDocuments = [];

    for (const tag of tags) {
        //Mongoose Query object. so we are building the database query and storing it in query
        const query = tagsModel.findOneAndUpdate(
            { title: tag },  //WHAT document should I look for? so this is the search condition.
            { $setOnInsert: { title: tag } }, //WHAT should I change?so this MongoDB update operator is the change to make if an "insert" happens. "Only apply this data if MongoDB actually performs an INSERT." ie, if upsert is true then insert is happening and if it is happening set the title to tag
            {//WHAT rules/options should I use? These are instructions controlling the operation's behavior/result.
                returnDocument: "after",//returns the document after the operation. Without new: true, Mongoose normally returns the stale document before the update and with new it returns the document after the operation..
                upsert: true//makes it create a document if nothing matches.
                /*
                find
                ↓
                if found → update
                if not found → CREATE
                */
            }
        );

        if (session) {//doubt
            query.session(session);//Associate this Mongoose query with this MongoDB session.
            //Mongoose explicitly describes .session(session) as setting the MongoDB session associated with the query, which is how a query is marked as belonging to a transaction.
            //MongoDB's transaction documentation explicitly requires each operation participating in the transaction to be associated with the session. MongoDB
        }

        const tagDocument = await query;

        if (!tagDocument) {
            throw new Error(
                `Failed to resolve tag: ${tag}`
            );
        }

        tagDocuments.push(tagDocument);
    }

    return tagDocuments.map(
        (tag) => tag._id
    );
}

export default resolveTags;