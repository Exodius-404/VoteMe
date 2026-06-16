const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    photo: { type: String, required: true },
    votedFor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    manualVotes: { type: Number, default: 0 }
});

const User = mongoose.model('User', userSchema);

module.exports = User;