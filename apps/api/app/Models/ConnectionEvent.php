<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class ConnectionEvent extends Model {
    protected $fillable = ['subject_type','subject_id','actor_user_id','from_status','to_status','note'];
}
