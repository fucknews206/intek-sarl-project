<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class CommentRevision extends Model { protected $fillable = ['comment_id', 'edited_by', 'content']; }
