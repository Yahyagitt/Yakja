import mongoose from "mongoose";
import { shareTypes } from "../config/shareTypes.config.js";

// new Schema(schemaFields, schemaOptions)
const linksSchema = new mongoose.Schema({
    shareId: {
        type: String,
        required: true,
        unique: true
        //unique: true applies to the entire MongoDB collection, not just to one user's documents.
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "users",//collection
        required: true//as every share belongs to someone
    },
    shareType: {
        type: String,
        enum: shareTypes,
        required: true
    },
    contentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "content",//collection
    },
    
},
{
    timestamps: true //Schema configuration option
})

//compound + partial + unique indexing
linksSchema.index(
    //Define a MongoDB index for this schema.
    //An index is a database structure that helps MongoDB efficiently find documents and can enforce uniqueness.
    { userId: 1, shareType: 1 }, //compound indexing
    //This describes which fields participate in the index.
    //Build an index based on the combination of userId and shareType.
    //The 1 means: ascending index order.
    {//This is the index configuration.
        //MongoDB must not allow two documents with the same indexed key.
        unique: true,// unique indexing
        //you don't want the same uniqueness rule applied to all shares. so we use partialFilterExpression
        partialFilterExpression: {//partial indexing
            shareType: "brain"
            //Only apply this unique-index rule to documents whose shareType is "brain"
            //Only documents where shareType is "brain" participate in this index.
        }
    }
)

linksSchema.index(
    { contentId: 1, shareType: 1 },
    {
        unique: true,
        partialFilterExpression: {
            shareType: "content"
        }
    }
)

/*“Can two requests execute this code at the same time, and if they do, can they both make a decision based on the same old state?”
That is the pattern that lets you spot race conditions instead of only recognizing them after someone points them out.*/

const linksModel = mongoose.model("links", linksSchema)

export default linksModel

/*
Rate limiting
     ↓
controls HOW MANY requests

while the race condition concerns:

Race condition
     ↓
WHAT HAPPENS when requests overlap

Race condition was the problem that arsied here....what is why we used linksSchema.index.....these are called unique index.

A unique index says:
"MongoDB must never allow two documents with the same indexed value(s)."

Your requirement is:
A user can have only ONE brain share.
That's a database rule.
So we tell MongoDB:
For brain shares:
(userId + shareType)
must be unique.

For example:
Alice + brain
can exist once.
But:
Alice + content
can exist.
And:
Bob + brain
can exist.

!!Race Condition:
Suppose Alice clicks:

"Create brain share"

twice very quickly.

Her browser sends:

Request A
Request B

The server can process them concurrently.

Now watch what happens:

                    DATABASE
                       │
        ┌──────────────┴──────────────┐
        │                             │
    Request A                     Request B
        │                             │
        │ findOne()                  │ findOne()
        │                             │
        ▼                             ▼
   "nothing found"               "nothing found"
        │                             │
        │                             │
        ▼                             ▼
    create A                     create B
        │                             │
        └──────────────┬──────────────┘
                       ▼
                 TWO SHARES

You end up with:

Alice
 ├── brain share → abc123
 └── brain share → xyz789

Even though your code says:
"If one exists, don't create another."

Both requests checked before either one had created the share.
That's the race condition.


!!What the index does during the race:
Now imagine the exact same race again.

Request A                  Request B
    │                          │
    ▼                          ▼
findOne → nothing          findOne → nothing
    │                          │
    ▼                          ▼
create share               create share
    │                          │
    ▼                          ▼
 MongoDB                     MongoDB
    │                          │
    │      UNIQUE INDEX        │
    └──────────┬───────────────┘
               ▼
       Only one can win

Suppose Request A creates:
Alice + brain

Request B then tries:
Alice + brain

MongoDB says:
No. That combination already exists.
and rejects the second insert.

So the database itself guarantees the rule.
*/

/*
So remember this distinction

This is the important part:

                 RATE LIMITING
                      ↓
             "How many requests
              can you make?"
                      │
                      │
                      ✕
              NOT a race solution


                 UNIQUE INDEX
                      ↓
             "What data combinations
              can exist?"
                      │
                      ↓
              Prevents duplicates
              even under concurrency
*/